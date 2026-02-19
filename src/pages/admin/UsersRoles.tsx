import { useEffect, useState, useMemo } from "react";
import { Users, Search, CheckCircle, Ban, KeyRound, Crown, Eye, RotateCcw, ExternalLink } from "lucide-react";
import { adminAction } from "@/lib/useAdminAction";
import { useImpersonation } from "@/lib/impersonation";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";

type UserRow = {
  id: string;
  email: string;
  full_name: string | null;
  phone_number: string | null;
  roles: string[];
  plan: string;
  is_disabled: boolean;
  email_confirmed_at: string | null;
  created_at: string;
  last_sign_in_at: string | null;
};

export default function UsersRoles() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { startImpersonation } = useImpersonation();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterConfirmed, setFilterConfirmed] = useState<string>("all");
  const [filterPlan, setFilterPlan] = useState<string>("all");
  const [filterDisabled, setFilterDisabled] = useState<string>("all");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    onConfirm: () => Promise<void>;
  }>({ open: false, title: "", description: "", onConfirm: async () => {} });

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const data = await adminAction<{ users: UserRow[] }>("list_users");
      setUsers(data.users);
    } catch (err: any) {
      toast({ title: "Failed to load users", description: err.message, variant: "destructive" });
    }
    setLoading(false);
  };

  useEffect(() => { fetchUsers(); }, []);

  const filtered = useMemo(() => {
    return users.filter((u) => {
      if (search && !u.email.toLowerCase().includes(search.toLowerCase()) && !(u.full_name?.toLowerCase().includes(search.toLowerCase()))) return false;
      if (filterConfirmed === "confirmed" && !u.email_confirmed_at) return false;
      if (filterConfirmed === "unconfirmed" && u.email_confirmed_at) return false;
      if (filterPlan !== "all" && u.plan !== filterPlan) return false;
      if (filterDisabled === "active" && u.is_disabled) return false;
      if (filterDisabled === "disabled" && !u.is_disabled) return false;
      return true;
    });
  }, [users, search, filterConfirmed, filterPlan, filterDisabled]);

  const doAction = async (label: string, fn: () => Promise<void>) => {
    setActionLoading(label);
    try {
      await fn();
      toast({ title: label });
      fetchUsers();
    } catch (err: any) {
      toast({ title: `Failed: ${label}`, description: err.message, variant: "destructive" });
    }
    setActionLoading(null);
  };

  const handleConfirmEmail = (u: UserRow) => {
    setConfirmDialog({
      open: true,
      title: "Confirm Email",
      description: `Mark ${u.email} as email-confirmed?`,
      onConfirm: () => doAction("Email confirmed", () => adminAction("confirm_user", { user_id: u.id })),
    });
  };

  const handleToggleDisabled = (u: UserRow) => {
    const newState = !u.is_disabled;
    setConfirmDialog({
      open: true,
      title: newState ? "Disable User" : "Enable User",
      description: newState
        ? `Disable ${u.email}? They will not be able to sign in.`
        : `Re-enable ${u.email}?`,
      onConfirm: () => doAction(newState ? "User disabled" : "User enabled", () =>
        adminAction("toggle_user_disabled", { user_id: u.id, is_disabled: newState })
      ),
    });
  };

  const handlePasswordReset = (u: UserRow) => {
    setConfirmDialog({
      open: true,
      title: "Send Password Reset",
      description: `Send a password reset email to ${u.email}?`,
      onConfirm: () => doAction("Password reset sent", () => adminAction("send_password_reset", { email: u.email })),
    });
  };

  const handleSetPlan = (u: UserRow, plan: string) => {
    doAction(`Plan set to ${plan}`, () => adminAction("set_plan", { user_id: u.id, plan }));
  };

  const handleSetRole = (u: UserRow, role: string) => {
    if (role === "none") {
      doAction("Role removed", () => adminAction("remove_role", { user_id: u.id }));
    } else {
      doAction(`Role set to ${role}`, () => adminAction("set_role", { user_id: u.id, role }));
    }
  };

  const handleImpersonate = async (u: UserRow) => {
    setActionLoading("impersonate");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No active session");

      const result = await adminAction<{ token_hash: string; email: string; expires_at: string; user_id: string }>(
        "impersonate_user",
        { user_id: u.id }
      );

      // Backup current admin session
      const adminSessionBackup = JSON.stringify({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });

      // Verify with OTP using the token hash
      const { error: otpErr } = await supabase.auth.verifyOtp({
        type: "magiclink",
        token_hash: result.token_hash,
      });
      if (otpErr) throw otpErr;

      startImpersonation({
        userId: u.id,
        email: u.email,
        expiresAt: result.expires_at,
        adminSession: adminSessionBackup,
      });

      navigate("/");
    } catch (err: any) {
      toast({ title: "Impersonation failed", description: err.message, variant: "destructive" });
    }
    setActionLoading(null);
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Users className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Users & Management</h1>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by email or name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={filterConfirmed} onValueChange={setFilterConfirmed}>
          <SelectTrigger className="w-[140px]"><SelectValue placeholder="Confirmed" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="confirmed">Confirmed</SelectItem>
            <SelectItem value="unconfirmed">Unconfirmed</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterPlan} onValueChange={setFilterPlan}>
          <SelectTrigger className="w-[120px]"><SelectValue placeholder="Plan" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Plans</SelectItem>
            <SelectItem value="free">Free</SelectItem>
            <SelectItem value="premium">Premium</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterDisabled} onValueChange={setFilterDisabled}>
          <SelectTrigger className="w-[120px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="disabled">Disabled</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" size="icon" onClick={fetchUsers} disabled={loading}>
          <RotateCcw className="h-4 w-4" />
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : (
        <div className="rounded-md border overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Confirmed</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead>Last Sign In</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">No users found.</TableCell>
                </TableRow>
              ) : (
                filtered.map((u) => (
                  <TableRow key={u.id} className={u.is_disabled ? "opacity-60" : ""}>
                    <TableCell className="font-medium">{u.email}</TableCell>
                    <TableCell>
                      {u.is_disabled ? (
                        <Badge variant="destructive" className="text-xs">Disabled</Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs">Active</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.plan === "premium" ? "default" : "outline"} className="text-xs capitalize">
                        {u.plan}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Select
                        value={u.roles[0] || "none"}
                        onValueChange={(v) => handleSetRole(u, v)}
                      >
                        <SelectTrigger className="w-28 h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="editor">Editor</SelectItem>
                          <SelectItem value="viewer">Viewer</SelectItem>
                          <SelectItem value="none">No Role</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      {u.email_confirmed_at ? (
                        <CheckCircle className="h-4 w-4 text-primary" />
                      ) : (
                        <span className="text-xs text-muted-foreground">No</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">{format(new Date(u.created_at), "MMM d, yyyy")}</TableCell>
                    <TableCell className="text-xs">{u.last_sign_in_at ? format(new Date(u.last_sign_in_at), "MMM d, yyyy HH:mm") : "Never"}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-8 text-xs" disabled={!!actionLoading}>
                            Actions
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => navigate(`/admin/users/${u.id}`)}>
                            <ExternalLink className="h-4 w-4 mr-2" /> View Details
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {!u.email_confirmed_at && (
                            <DropdownMenuItem onClick={() => handleConfirmEmail(u)}>
                              <CheckCircle className="h-4 w-4 mr-2" /> Confirm Email
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => handleToggleDisabled(u)}>
                            <Ban className="h-4 w-4 mr-2" /> {u.is_disabled ? "Enable" : "Disable"} User
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handlePasswordReset(u)}>
                            <KeyRound className="h-4 w-4 mr-2" /> Send Password Reset
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => handleSetPlan(u, u.plan === "premium" ? "free" : "premium")}>
                            <Crown className="h-4 w-4 mr-2" /> Set {u.plan === "premium" ? "Free" : "Premium"} Plan
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => handleImpersonate(u)}>
                            <Eye className="h-4 w-4 mr-2" /> Impersonate
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <p className="text-xs text-muted-foreground mt-2">{filtered.length} user(s) shown</p>

      {/* Confirm Dialog */}
      <Dialog open={confirmDialog.open} onOpenChange={(o) => setConfirmDialog((d) => ({ ...d, open: o }))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirmDialog.title}</DialogTitle>
            <DialogDescription>{confirmDialog.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDialog((d) => ({ ...d, open: false }))}>Cancel</Button>
            <Button
              onClick={async () => {
                setConfirmDialog((d) => ({ ...d, open: false }));
                await confirmDialog.onConfirm();
              }}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
