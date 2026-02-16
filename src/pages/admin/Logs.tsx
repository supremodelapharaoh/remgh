import { useEffect, useState } from "react";
import { ScrollText, Download } from "lucide-react";
import { adminAction } from "@/lib/useAdminAction";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

type DeliveryLog = {
  id: string;
  reminder_id: string | null;
  owner_id: string | null;
  guest_id: string | null;
  recipient_email: string;
  status: string;
  provider_message_id: string | null;
  error_message: string | null;
  created_at: string;
};

type AuditLog = {
  id: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: any;
  created_at: string;
  user_id: string | null;
};

function downloadCSV(rows: Record<string, any>[], filename: string) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const csv = [keys.join(","), ...rows.map((r) => keys.map((k) => JSON.stringify(r[k] ?? "")).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Logs() {
  const { toast } = useToast();
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [deliveryLogs, setDeliveryLogs] = useState<DeliveryLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      adminAction<{ logs: AuditLog[] }>("get_audit_logs"),
      adminAction<{ logs: DeliveryLog[] }>("get_delivery_logs"),
    ]).then(([a, d]) => {
      setAuditLogs(a.logs);
      setDeliveryLogs(d.logs);
    }).catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      toast({ title: "Failed to load logs", description: msg, variant: "destructive" });
    }).finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-md border border-destructive bg-destructive/10 p-6 text-center">
        <p className="text-destructive font-medium">Error loading logs</p>
        <p className="text-sm text-muted-foreground mt-1">{error}</p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-6">
        <ScrollText className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Logs</h1>
      </div>

      <Tabs defaultValue="delivery">
        <TabsList className="mb-4">
          <TabsTrigger value="delivery">Delivery Logs ({deliveryLogs.length})</TabsTrigger>
          <TabsTrigger value="audit">Audit Logs ({auditLogs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="delivery">
          <div className="flex justify-end mb-3">
            <Button variant="outline" size="sm" onClick={() => downloadCSV(deliveryLogs, "delivery-logs.csv")}>
              <Download className="mr-1 h-4 w-4" /> Export CSV
            </Button>
          </div>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Recipient</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Error</TableHead>
                  <TableHead>Provider ID</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deliveryLogs.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">No delivery logs yet. Logs appear after emails are sent.</TableCell></TableRow>
                ) : deliveryLogs.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="font-medium">{l.recipient_email}</TableCell>
                    <TableCell><Badge variant={l.status === "sent" ? "default" : "destructive"}>{l.status}</Badge></TableCell>
                    <TableCell className="text-xs max-w-[200px] truncate">{l.error_message || "—"}</TableCell>
                    <TableCell className="text-xs font-mono">{l.provider_message_id?.slice(0, 12) || "—"}</TableCell>
                    <TableCell className="text-sm">{format(new Date(l.created_at), "MMM d, yyyy HH:mm")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="audit">
          <div className="flex justify-end mb-3">
            <Button variant="outline" size="sm" onClick={() => downloadCSV(auditLogs, "audit-logs.csv")}>
              <Download className="mr-1 h-4 w-4" /> Export CSV
            </Button>
          </div>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Action</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {auditLogs.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">No audit logs yet.</TableCell></TableRow>
                ) : auditLogs.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="font-medium">{l.action}</TableCell>
                    <TableCell>{l.target_type ? `${l.target_type}:${l.target_id?.slice(0, 8)}` : "—"}</TableCell>
                    <TableCell className="text-xs max-w-[200px] truncate">{l.details ? JSON.stringify(l.details) : "—"}</TableCell>
                    <TableCell className="text-sm">{format(new Date(l.created_at), "MMM d, yyyy HH:mm")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
