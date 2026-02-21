import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { adminAction } from "@/lib/useAdminAction";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { ArrowLeft, CheckCircle, XCircle, Ban, Shield, Mail, Phone, User, Calendar, Crown, Clock, Edit, Save, X, Wallet, Plus, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

type UserDetails = {
  auth: {
    id: string;
    email: string;
    email_confirmed_at: string | null;
    created_at: string;
    last_sign_in_at: string | null;
  };
  profile: {
    id: string;
    full_name: string | null;
    phone_number: string;
    email: string | null;
  } | null;
  plan: string;
  is_disabled: boolean;
  disabled_at: string | null;
  roles: string[];
  wallet_balance: number;
  reminders: any[];
  delivery_logs: any[];
  audit_logs: any[];
};

export default function UserDetail() {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [data, setData] = useState<UserDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Edit state
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");

  // Search/filter for reminders
  const [reminderSearch, setReminderSearch] = useState("");

  // Wallet adjustment state
  const [adjustCredits, setAdjustCredits] = useState("");
  const [adjustReason, setAdjustReason] = useState("");

  const fetchDetails = async () => {
    setLoading(true);
    try {
      const result = await adminAction<UserDetails>("get_user_details", { user_id: userId });
      setData(result);
      setEditName(result.profile?.full_name ?? "");
      setEditPhone(result.profile?.phone_number ?? "");
    } catch (err: any) {
      toast({ title: "Failed to load user", description: err.message, variant: "destructive" });
    }
    setLoading(false);
  };

  useEffect(() => { fetchDetails(); }, [userId]);

  const doAction = async (label: string, fn: () => Promise<void>) => {
    setActionLoading(true);
    try {
      await fn();
      toast({ title: label });
      fetchDetails();
    } catch (err: any) {
      toast({ title: `Failed: ${label}`, description: err.message, variant: "destructive" });
    }
    setActionLoading(false);
  };

  const handleSaveProfile = () => {
    doAction("Profile updated", () =>
      adminAction("update_user_profile", {
        user_id: userId,
        full_name: editName.trim(),
        phone_number: editPhone.trim(),
      })
    );
    setEditing(false);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">User not found.</p>
        <Button variant="link" onClick={() => navigate("/admin/users")}>Back to users</Button>
      </div>
    );
  }

  const { auth, profile, plan, is_disabled, roles, wallet_balance, reminders, delivery_logs, audit_logs } = data;

  const handleWalletAdjust = (direction: "add" | "deduct") => {
    const credits = parseInt(adjustCredits);
    if (!credits || credits <= 0) {
      toast({ title: "Enter a valid number of credits", variant: "destructive" });
      return;
    }
    if (!adjustReason.trim()) {
      toast({ title: "Please provide a reason", variant: "destructive" });
      return;
    }
    const amount = direction === "add" ? credits : -credits;
    doAction(`${direction === "add" ? "Added" : "Deducted"} ${credits} credits`, async () => {
      await adminAction("adjust_wallet", { user_id: userId, amount, reason: adjustReason.trim() });
      setAdjustCredits("");
      setAdjustReason("");
    });
  };

  const filteredReminders = reminders.filter((r) =>
    !reminderSearch ||
    r.title?.toLowerCase().includes(reminderSearch.toLowerCase()) ||
    r.email?.toLowerCase().includes(reminderSearch.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate("/admin/users")}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold">{profile?.full_name || auth.email}</h1>
          <p className="text-sm text-muted-foreground">{auth.email}</p>
        </div>
      </div>

      {/* Summary + Edit Card */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <User className="h-4 w-4" /> User Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Full Name</span>
              <span className="font-medium">{profile?.full_name || "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Phone</span>
              <span className="font-medium">{profile?.phone_number || "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Email</span>
              <span className="font-medium">{auth.email}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Email Confirmed</span>
              {auth.email_confirmed_at ? (
                <Badge variant="secondary" className="text-xs gap-1"><CheckCircle className="h-3 w-3" /> Confirmed</Badge>
              ) : (
                <Badge variant="destructive" className="text-xs gap-1"><XCircle className="h-3 w-3" /> Unconfirmed</Badge>
              )}
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Status</span>
              {is_disabled ? (
                <Badge variant="destructive" className="text-xs">Disabled</Badge>
              ) : (
                <Badge variant="secondary" className="text-xs">Active</Badge>
              )}
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Plan</span>
              <Badge variant={plan === "premium" ? "default" : "outline"} className="text-xs capitalize">{plan}</Badge>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Roles</span>
              <span className="font-medium capitalize">{roles.length > 0 ? roles.join(", ") : "None"}</span>
            </div>
            <Separator />
            <div className="flex justify-between">
              <span className="text-muted-foreground">Created</span>
              <span className="text-xs">{format(new Date(auth.created_at), "MMM d, yyyy HH:mm")}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Last Sign In</span>
              <span className="text-xs">{auth.last_sign_in_at ? format(new Date(auth.last_sign_in_at), "MMM d, yyyy HH:mm") : "Never"}</span>
            </div>
          </CardContent>
        </Card>

        {/* Admin Actions Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center justify-between">
              <span className="flex items-center gap-2"><Edit className="h-4 w-4" /> Admin Actions</span>
              {!editing && (
                <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                  <Edit className="h-3 w-3 mr-1" /> Edit Profile
                </Button>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {editing ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>Full Name</Label>
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Phone Number</Label>
                  <Input value={editPhone} onChange={(e) => setEditPhone(e.target.value)} />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleSaveProfile} disabled={actionLoading}>
                    <Save className="h-3 w-3 mr-1" /> Save
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditing(false)}>
                    <X className="h-3 w-3 mr-1" /> Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={plan === "premium" ? "outline" : "default"}
                    disabled={actionLoading}
                    onClick={() => doAction(`Plan set to ${plan === "premium" ? "free" : "premium"}`, () =>
                      adminAction("set_plan", { user_id: userId, plan: plan === "premium" ? "free" : "premium" })
                    )}
                  >
                    <Crown className="h-3 w-3 mr-1" /> Set {plan === "premium" ? "Free" : "Premium"}
                  </Button>

                  <Button
                    size="sm"
                    variant={is_disabled ? "default" : "destructive"}
                    disabled={actionLoading}
                    onClick={() => doAction(is_disabled ? "User enabled" : "User disabled", () =>
                      adminAction("toggle_user_disabled", { user_id: userId, is_disabled: !is_disabled })
                    )}
                  >
                    <Ban className="h-3 w-3 mr-1" /> {is_disabled ? "Enable" : "Disable"} User
                  </Button>

                  {!auth.email_confirmed_at && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={actionLoading}
                      onClick={() => doAction("Email confirmed", () =>
                        adminAction("confirm_user", { user_id: userId })
                      )}
                    >
                      <CheckCircle className="h-3 w-3 mr-1" /> Confirm Email
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actionLoading}
                    onClick={() => doAction("Password reset sent", () =>
                      adminAction("send_password_reset", { email: auth.email })
                    )}
                  >
                    <Mail className="h-3 w-3 mr-1" /> Password Reset
                  </Button>
                </div>
              </div>
            )}

            <Separator />
            <div className="space-y-1">
              <Label className="text-muted-foreground text-xs">Internal Notes</Label>
              <Textarea placeholder="Add internal notes about this user..." className="text-sm" rows={3} />
              <p className="text-xs text-muted-foreground">Notes are for admin reference only (not saved yet — placeholder).</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Wallet Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Wallet className="h-4 w-4" /> Wallet
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold">{wallet_balance}</span>
            <span className="text-sm text-muted-foreground">credits</span>
          </div>
          <Separator />
          <div className="space-y-3">
            <Label className="text-sm font-medium">Adjust Credits</Label>
            <Input
              type="number"
              min={1}
              placeholder="Number of credits"
              value={adjustCredits}
              onChange={(e) => setAdjustCredits(e.target.value)}
            />
            <Input
              placeholder="Reason for adjustment"
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={actionLoading || !adjustCredits || !adjustReason.trim()}
                onClick={() => handleWalletAdjust("add")}
              >
                <Plus className="h-3 w-3 mr-1" /> Add
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={actionLoading || !adjustCredits || !adjustReason.trim()}
                onClick={() => handleWalletAdjust("deduct")}
              >
                <Minus className="h-3 w-3 mr-1" /> Deduct
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs defaultValue="reminders">
        <TabsList>
          <TabsTrigger value="reminders">Reminders ({reminders.length})</TabsTrigger>
          <TabsTrigger value="delivery">Delivery Logs ({delivery_logs.length})</TabsTrigger>
          <TabsTrigger value="audit">Audit Trail ({audit_logs.length})</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
        </TabsList>

        <TabsContent value="reminders" className="space-y-3">
          <Input
            placeholder="Search reminders…"
            value={reminderSearch}
            onChange={(e) => setReminderSearch(e.target.value)}
            className="max-w-sm"
          />
          <div className="rounded-md border overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Channel</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Scheduled</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredReminders.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">No reminders found.</TableCell></TableRow>
                ) : (
                  filteredReminders.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.title}</TableCell>
                      <TableCell><Badge variant="outline" className="text-xs capitalize">{r.channel}</Badge></TableCell>
                      <TableCell>
                        <Badge variant={r.status === "sent" ? "default" : r.status === "failed" ? "destructive" : "secondary"} className="text-xs capitalize">
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">{format(new Date(r.scheduled_datetime), "MMM d, yyyy HH:mm")}</TableCell>
                      <TableCell className="text-xs">{format(new Date(r.created_at), "MMM d, yyyy")}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="delivery">
          <div className="rounded-md border overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Channel</TableHead>
                  <TableHead>Recipient</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Error</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {delivery_logs.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">No delivery logs.</TableCell></TableRow>
                ) : (
                  delivery_logs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="capitalize text-xs">{l.channel}</TableCell>
                      <TableCell className="text-xs">{l.recipient}</TableCell>
                      <TableCell>
                        <Badge variant={l.status === "sent" ? "default" : "destructive"} className="text-xs">{l.status}</Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">{l.error_message || "—"}</TableCell>
                      <TableCell className="text-xs">{format(new Date(l.created_at), "MMM d HH:mm")}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="audit">
          <div className="rounded-md border overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Action</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Metadata</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {audit_logs.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6">No audit logs.</TableCell></TableRow>
                ) : (
                  audit_logs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="font-medium text-xs">{l.action}</TableCell>
                      <TableCell className="text-xs">{l.actor_user_id?.slice(0, 8) ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[250px] truncate">
                        {l.metadata ? JSON.stringify(l.metadata) : "—"}
                      </TableCell>
                      <TableCell className="text-xs">{format(new Date(l.created_at), "MMM d HH:mm")}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="payments">
          <Card>
            <CardContent className="py-12 text-center">
              <Crown className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
              <p className="text-muted-foreground">Payment & subscription history will appear here once billing is integrated.</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
