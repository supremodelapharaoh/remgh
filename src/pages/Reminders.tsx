import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useUserPlan } from "@/hooks/useUserPlan";
import { getGuestId } from "@/lib/guest";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { Plus, Search, MoreVertical, Calendar, Trash2, Copy, Sparkles, Info } from "lucide-react";
import AppHeader from "@/components/AppHeader";

interface Reminder {
  id: string;
  title: string;
  message: string;
  email: string;
  scheduled_datetime: string;
  timezone: string;
  repeat_type: string;
  priority: string;
  status: string;
  overall_status: string;
  created_at: string;
  delivery_channels: string[] | null;
  rejection_reason: string | null;
}

const statusStyles: Record<string, string> = {
  scheduled: "bg-primary/10 text-primary border-primary/20",
  approved: "bg-blue-100 text-blue-700 border-blue-200",
  pending_approval: "bg-yellow-100 text-yellow-700 border-yellow-200",
  sent: "bg-green-100 text-green-700 border-green-200",
  failed: "bg-destructive/10 text-destructive border-destructive/20",
  rejected: "bg-red-100 text-red-700 border-red-200",
  partial_sent: "bg-orange-100 text-orange-700 border-orange-200",
};

const statusLabels: Record<string, string> = {
  pending_approval: "Pending Approval",
  approved: "Approved",
  rejected: "Rejected",
  scheduled: "Scheduled",
  sent: "Sent",
  failed: "Failed",
  partial_sent: "Partial",
};

export default function Reminders() {
  const { user } = useAuth();
  const { plan, isGuest: isGuestPlan } = useUserPlan();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const isGuest = !user;

  const fetchReminders = async () => {
    if (isGuest) {
      const guestId = getGuestId();
      try {
        const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/get-guest-reminders?guest_id=${encodeURIComponent(guestId)}`;
        const res = await fetch(url, {
          headers: { "apikey": import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        });
        const json = await res.json();
        if (json.error) {
          toast({ title: "Error", description: json.error, variant: "destructive" });
        } else {
          setReminders(json.reminders ?? []);
        }
      } catch (err: any) {
        toast({ title: "Error", description: err.message, variant: "destructive" });
      }
    } else {
      const { data, error } = await supabase
        .from("reminders")
        .select("*")
        .order("scheduled_datetime", { ascending: true });

      if (error) {
        toast({ title: "Error", description: error.message, variant: "destructive" });
      } else {
        setReminders(data ?? []);
      }
    }
    setLoading(false);
  };

  useEffect(() => { fetchReminders(); }, [user]);

  const handleDelete = async (id: string) => {
    if (isGuest) { toast({ title: "Sign up required", description: "Sign up to manage your reminders.", variant: "destructive" }); return; }
    const { error } = await supabase.from("reminders").delete().eq("id", id);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); }
    else { setReminders((prev) => prev.filter((r) => r.id !== id)); toast({ title: "Deleted", description: "Reminder removed." }); }
  };

  const handleDuplicate = async (reminder: Reminder) => {
    if (isGuest) { toast({ title: "Sign up required", description: "Sign up to duplicate reminders.", variant: "destructive" }); return; }
    const { error } = await supabase.from("reminders").insert({
      user_id: user!.id,
      title: reminder.title + " (copy)",
      message: reminder.message,
      email: reminder.email,
      scheduled_datetime: reminder.scheduled_datetime,
      timezone: reminder.timezone,
      repeat_type: reminder.repeat_type,
      priority: reminder.priority,
    });
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); }
    else { fetchReminders(); toast({ title: "Duplicated", description: "Reminder copied." }); }
  };

  const getDisplayStatus = (r: Reminder) => r.overall_status || r.status;

  const filtered = reminders
    .filter((r) => {
      if (filter === "all") return true;
      const s = getDisplayStatus(r);
      return s === filter;
    })
    .filter((r) => r.title.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-lg px-4 py-8">
        {isGuestPlan && (
          <Alert className="mb-4 border-primary/20 bg-primary/5">
            <Sparkles className="h-4 w-4 text-primary" />
            <AlertDescription className="flex items-center justify-between">
              <span className="text-sm">Upgrade to unlock recurring reminders & SMS.</span>
              <Button size="sm" variant="outline" className="ml-3 shrink-0" onClick={() => navigate("/auth")}>Sign Up</Button>
            </AlertDescription>
          </Alert>
        )}
        {plan === "free" && (
          <Alert className="mb-4 border-primary/20 bg-primary/5">
            <Sparkles className="h-4 w-4 text-primary" />
            <AlertDescription className="flex items-center justify-between">
              <span className="text-sm">Upgrade to Premium for SMS & unlimited reminders.</span>
              <Button size="sm" variant="outline" className="ml-3 shrink-0" onClick={() => navigate("/upgrade")}>Upgrade</Button>
            </AlertDescription>
          </Alert>
        )}
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-bold">My Reminders</h1>
        </div>

        <div className="relative mb-4">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search reminders..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        <Tabs value={filter} onValueChange={setFilter} className="mb-6">
          <TabsList className="w-full">
            <TabsTrigger value="all" className="flex-1">All</TabsTrigger>
            <TabsTrigger value="pending_approval" className="flex-1">Pending</TabsTrigger>
            <TabsTrigger value="scheduled" className="flex-1">Scheduled</TabsTrigger>
            <TabsTrigger value="sent" className="flex-1">Sent</TabsTrigger>
            <TabsTrigger value="failed" className="flex-1">Failed</TabsTrigger>
          </TabsList>
        </Tabs>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">
            <Calendar className="mx-auto mb-3 h-10 w-10 opacity-40" />
            <p>No reminders found</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((r) => {
              const displayStatus = getDisplayStatus(r);
              return (
                <Card key={r.id} className="shadow-sm hover:shadow-md transition-shadow">
                  <CardContent className="flex items-center justify-between p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h3 className="font-semibold truncate">{r.title}</h3>
                        <Badge variant="outline" className={cn(statusStyles[displayStatus] || "")}>
                          {statusLabels[displayStatus] || displayStatus}
                        </Badge>
                        {r.delivery_channels && r.delivery_channels.length > 0 && (
                          <div className="flex gap-1">
                            {r.delivery_channels.map(ch => (
                              <Badge key={ch} variant="secondary" className="text-xs">{ch}</Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {format(new Date(r.scheduled_datetime), "PPP 'at' p")}
                      </p>
                      {displayStatus === "rejected" && r.rejection_reason && (
                        <p className="text-xs text-destructive mt-1 flex items-center gap-1">
                          <Info className="h-3 w-3" /> {r.rejection_reason}
                        </p>
                      )}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="shrink-0">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => handleDuplicate(r)}>
                          <Copy className="mr-2 h-4 w-4" /> Duplicate
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleDelete(r.id)} className="text-destructive">
                          <Trash2 className="mr-2 h-4 w-4" /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <Button className="fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-xl" size="icon" onClick={() => navigate("/")}>
          <Plus className="h-6 w-6" />
        </Button>
      </main>
    </div>
  );
}
