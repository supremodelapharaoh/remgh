import { useEffect, useState } from "react";
import { Shield, Check, X, Trash2, Eye, AlertTriangle } from "lucide-react";
import { adminAction } from "@/lib/useAdminAction";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";

const PROFANITY_KEYWORDS = ["spam", "scam", "free money", "click here", "winner", "congratulations"];

interface ModerationReminder {
  id: string;
  title: string;
  message: string;
  email_recipients: string[] | null;
  sms_recipients: string[] | null;
  delivery_channels: string[] | null;
  scheduled_datetime: string;
  sms_estimated_credits: number | null;
  user_id: string | null;
  created_at: string;
  priority: string;
}

export default function Moderation() {
  const { toast } = useToast();
  const [reminders, setReminders] = useState<ModerationReminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedReminder, setSelectedReminder] = useState<ModerationReminder | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [processing, setProcessing] = useState(false);

  const fetchQueue = async () => {
    setLoading(true);
    try {
      const result = await adminAction<{ reminders: ModerationReminder[] }>("get_moderation_queue", {});
      setReminders(result?.reminders ?? []);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setLoading(false);
  };

  useEffect(() => { fetchQueue(); }, []);

  const getRiskFlags = (r: ModerationReminder): string[] => {
    const flags: string[] = [];
    const emailCount = r.email_recipients?.length ?? 0;
    const smsCount = r.sms_recipients?.length ?? 0;
    if (emailCount + smsCount > 5) flags.push("Many recipients");
    if ((r.message?.length ?? 0) > 500) flags.push("Long message");
    const combined = `${r.title} ${r.message}`.toLowerCase();
    for (const kw of PROFANITY_KEYWORDS) {
      if (combined.includes(kw)) { flags.push("Suspicious content"); break; }
    }
    return flags;
  };

  const handleApprove = async (id: string) => {
    setProcessing(true);
    try {
      await adminAction("moderate_reminder", { reminder_id: id, decision: "approve" });
      // SMS is scheduled with Arkesel only after moderation approval.
      const { data: scheduleResult, error: scheduleError } = await supabase.functions.invoke("schedule-reminder-sms", {
        body: { reminder_id: id },
      });
      if (scheduleError || scheduleResult?.error) {
        toast({
          title: "Reminder approved; SMS scheduling needs attention",
          description: scheduleError?.message || scheduleResult?.error || "The hourly fallback will handle this reminder.",
          variant: "destructive",
        });
      } else if (scheduleResult?.scheduled) {
        toast({ title: "Approved and SMS scheduled", description: "Arkesel will deliver the SMS at the selected time." });
      } else {
        toast({ title: "Approved", description: "The reminder will be handled by the normal delivery process." });
      }
      fetchQueue();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setProcessing(false);
  };

  const handleReject = async () => {
    if (!selectedReminder) return;
    setProcessing(true);
    try {
      await adminAction("moderate_reminder", { reminder_id: selectedReminder.id, decision: "reject", reason: rejectReason });
      toast({ title: "Rejected", description: "Reminder has been rejected." });
      setRejectDialogOpen(false);
      setSelectedReminder(null);
      setRejectReason("");
      fetchQueue();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setProcessing(false);
  };

  const handleDelete = async (id: string) => {
    setProcessing(true);
    try {
      await adminAction("moderate_reminder", { reminder_id: id, decision: "delete" });
      toast({ title: "Deleted", description: "Reminder deleted." });
      fetchQueue();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setProcessing(false);
  };

  const openRejectDialog = (r: ModerationReminder) => {
    setSelectedReminder(r);
    setRejectReason("");
    setRejectDialogOpen(true);
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Shield className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Moderation Queue</h1>
        <Badge variant="secondary" className="ml-2">{reminders.length} pending</Badge>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : reminders.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <Shield className="mx-auto h-10 w-10 opacity-40 mb-3" />
          <p>No reminders pending approval.</p>
        </div>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title / Message</TableHead>
                <TableHead>Channels</TableHead>
                <TableHead>Email #</TableHead>
                <TableHead>SMS #</TableHead>
                <TableHead>SMS Credits</TableHead>
                <TableHead>Scheduled</TableHead>
                <TableHead>Flags</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reminders.map((r) => {
                const flags = getRiskFlags(r);
                return (
                  <TableRow key={r.id}>
                    <TableCell className="max-w-[200px]">
                      <p className="font-medium truncate">{r.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{r.message?.slice(0, 80)}</p>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {(r.delivery_channels ?? []).map(ch => (
                          <Badge key={ch} variant="outline" className="text-xs">{ch}</Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>{r.email_recipients?.length ?? 0}</TableCell>
                    <TableCell>{r.sms_recipients?.length ?? 0}</TableCell>
                    <TableCell>{r.sms_estimated_credits ?? "—"}</TableCell>
                    <TableCell className="text-sm">{format(new Date(r.scheduled_datetime), "MMM d, HH:mm")}</TableCell>
                    <TableCell>
                      {flags.length > 0 ? (
                        <div className="flex flex-col gap-0.5">
                          {flags.map((f, i) => (
                            <span key={i} className="text-xs text-destructive flex items-center gap-1">
                              <AlertTriangle className="h-3 w-3" /> {f}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">None</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button size="sm" variant="default" onClick={() => handleApprove(r.id)} disabled={processing} title="Approve">
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => openRejectDialog(r)} disabled={processing} title="Reject">
                          <X className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => handleDelete(r.id)} disabled={processing} title="Delete">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Reject Dialog */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject Reminder</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Rejecting: <strong>{selectedReminder?.title}</strong></p>
            <Textarea
              placeholder="Reason for rejection (visible to user)..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setRejectDialogOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleReject} disabled={processing}>
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
