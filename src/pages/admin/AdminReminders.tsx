import { useEffect, useState } from "react";
import { Bell, Trash2, Search, ChevronLeft, RefreshCw, Download, Eye } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { adminAction } from "@/lib/useAdminAction";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

type Reminder = {
  id: string;
  title: string;
  email: string;
  status: string;
  overall_status: string;
  priority: string;
  is_guest: boolean;
  scheduled_datetime: string;
  created_at: string;
};

type Recipient = {
  id: string;
  email: string;
  status: string;
  attempt_count: number;
  error_message: string | null;
  sent_at: string | null;
  provider_message_id: string | null;
  acknowledged_at: string | null;
  completed_at: string | null;
  followup_count: number;
  last_email_sent_at: string | null;
  stop_alerts: boolean;
};

export default function AdminReminders() {
  const { toast } = useToast();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // Detail view
  const [detailReminder, setDetailReminder] = useState<Reminder | null>(null);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [recipientsLoading, setRecipientsLoading] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const fetchReminders = async () => {
    setLoading(true);
    let query = supabase
      .from("reminders")
      .select("id, title, email, status, overall_status, priority, is_guest, scheduled_datetime, created_at")
      .order("created_at", { ascending: false })
      .limit(500);

    if (statusFilter !== "all") query = query.eq("overall_status", statusFilter);

    const { data } = await query;
    setReminders((data as any) ?? []);
    setLoading(false);
  };

  useEffect(() => { fetchReminders(); }, [statusFilter]);

  const filtered = reminders.filter(
    (r) =>
      r.title.toLowerCase().includes(search.toLowerCase()) ||
      r.email.toLowerCase().includes(search.toLowerCase())
  );

  const toggleSelect = (id: string) => {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  };

  const toggleAll = () => {
    if (selected.size === filtered.length) setSelected(new Set());
    else setSelected(new Set(filtered.map((r) => r.id)));
  };

  const handleBulkDelete = async () => {
    if (!selected.size) return;
    try {
      await adminAction("bulk_delete_reminders", { ids: Array.from(selected) });
      toast({ title: "Deleted", description: `${selected.size} reminder(s) deleted.` });
      setSelected(new Set());
      fetchReminders();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const openDetail = async (reminder: Reminder) => {
    setDetailReminder(reminder);
    setRecipientsLoading(true);
    try {
      const result = await adminAction<{ recipients: Recipient[] }>("get_recipients", { reminder_id: reminder.id });
      setRecipients(result?.recipients ?? []);
    } catch {
      setRecipients([]);
    }
    setRecipientsLoading(false);
  };

  const handleRetryFailed = async () => {
    if (!detailReminder) return;
    setRetrying(true);
    try {
      const res = await supabase.functions.invoke("retry-failed-recipients", {
        body: { reminder_id: detailReminder.id },
      });
      if (res.error) throw res.error;
      if (res.data?.error) throw new Error(res.data.error);
      toast({ title: "Retry complete", description: `Sent: ${res.data.sent}, Failed: ${res.data.failed}` });
      openDetail(detailReminder); // refresh
      fetchReminders();
    } catch (err: any) {
      toast({ title: "Retry failed", description: err.message, variant: "destructive" });
    }
    setRetrying(false);
  };

  const exportRecipientsCsv = () => {
    if (recipients.length === 0) return;
    const headers = ["email", "status", "attempts", "error", "sent_at"];
    const rows = recipients.map((r) => [
      r.email, r.status, String(r.attempt_count), r.error_message || "", r.sent_at || "",
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.map((c) => `"${c}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `recipients-${detailReminder?.id?.slice(0, 8)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusColor = (s: string) => {
    switch (s) {
      case "sent": return "default";
      case "failed": return "destructive";
      case "scheduled": return "secondary";
      case "partial_failed": return "outline";
      case "pending": return "secondary";
      case "acknowledged": return "default";
      case "completed": return "default";
      default: return "outline";
    }
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Bell className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Reminders</h1>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search title or email..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="scheduled">Scheduled</SelectItem>
            <SelectItem value="sent">Sent</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
            <SelectItem value="partial_failed">Partial Failed</SelectItem>
          </SelectContent>
        </Select>
        {selected.size > 0 && (
          <Button variant="destructive" size="sm" onClick={handleBulkDelete}>
            <Trash2 className="mr-1 h-4 w-4" /> Delete ({selected.size})
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox checked={selected.size === filtered.length && filtered.length > 0} onCheckedChange={toggleAll} />
                </TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Scheduled</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="w-10"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">No reminders found.</TableCell>
                </TableRow>
              ) : (
                filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell><Checkbox checked={selected.has(r.id)} onCheckedChange={() => toggleSelect(r.id)} /></TableCell>
                    <TableCell className="font-medium max-w-[200px] truncate">{r.title}</TableCell>
                    <TableCell className="max-w-[180px] truncate">{r.email}</TableCell>
                    <TableCell><Badge variant={statusColor(r.overall_status || r.status)}>{r.overall_status || r.status}</Badge></TableCell>
                    <TableCell className="capitalize">{r.priority}</TableCell>
                    <TableCell className="text-sm">{format(new Date(r.scheduled_datetime), "MMM d, yyyy HH:mm")}</TableCell>
                    <TableCell>{r.is_guest ? <Badge variant="outline">Guest</Badge> : <Badge variant="secondary">User</Badge>}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => openDetail(r)} title="View recipients">
                        <Eye className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Recipient Detail Dialog */}
      <Dialog open={!!detailReminder} onOpenChange={(open) => { if (!open) setDetailReminder(null); }}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-primary" />
              Recipients: {detailReminder?.title}
            </DialogTitle>
          </DialogHeader>

          <div className="flex gap-2 mb-3">
            <Button size="sm" variant="outline" onClick={handleRetryFailed} disabled={retrying}>
              <RefreshCw className={`mr-1 h-4 w-4 ${retrying ? "animate-spin" : ""}`} />
              Resend Failed
            </Button>
            <Button size="sm" variant="outline" onClick={exportRecipientsCsv}>
              <Download className="mr-1 h-4 w-4" />
              Export CSV
            </Button>
          </div>

          {recipientsLoading ? (
            <div className="flex justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          ) : recipients.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">No recipient records found (legacy reminder).</p>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Email</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Acknowledged</TableHead>
                    <TableHead>Completed</TableHead>
                    <TableHead>Follow-ups</TableHead>
                    <TableHead>Last Sent</TableHead>
                    <TableHead>Last Error</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recipients.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.email}</TableCell>
                      <TableCell><Badge variant={statusColor(r.status)}>{r.status}</Badge></TableCell>
                      <TableCell className="text-sm">{r.acknowledged_at ? format(new Date(r.acknowledged_at), "MMM d, HH:mm") : "—"}</TableCell>
                      <TableCell className="text-sm">{r.completed_at ? format(new Date(r.completed_at), "MMM d, HH:mm") : "—"}</TableCell>
                      <TableCell>{r.followup_count}</TableCell>
                      <TableCell className="text-sm">{r.last_email_sent_at ? format(new Date(r.last_email_sent_at), "MMM d, HH:mm") : "—"}</TableCell>
                      <TableCell className="text-sm text-destructive max-w-[200px] truncate">{r.error_message || "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
