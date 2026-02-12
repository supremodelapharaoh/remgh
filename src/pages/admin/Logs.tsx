import { ScrollText } from "lucide-react";

export default function Logs() {
  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <ScrollText className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Logs</h1>
      </div>
      <p className="text-muted-foreground">Delivery logs and admin audit logs with CSV export — coming in Phase 2.</p>
    </div>
  );
}
