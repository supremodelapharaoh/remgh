import { LayoutDashboard } from "lucide-react";

export default function Dashboard() {
  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <LayoutDashboard className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Dashboard</h1>
      </div>
      <p className="text-muted-foreground">KPIs, success rate, and recent activity — coming in Phase 2.</p>
    </div>
  );
}
