import { useEffect, useState } from "react";
import { LayoutDashboard, Send, AlertTriangle, Clock, Users, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { adminAction } from "@/lib/useAdminAction";
import { useToast } from "@/hooks/use-toast";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

interface Stats {
  total: number;
  sent: number;
  failed: number;
  scheduled: number;
  guestCount: number;
  successRate: number;
  recentActivity: { date: string; count: number }[];
}

export default function Dashboard() {
  const { toast } = useToast();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminAction<Stats>("dashboard_stats")
      .then(setStats)
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        toast({ title: "Dashboard error", description: msg, variant: "destructive" });
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="rounded-md border border-destructive bg-destructive/10 p-6 text-center">
        <p className="text-destructive font-medium">Failed to load dashboard</p>
        <p className="text-sm text-muted-foreground mt-1">{error || "Unknown error"}</p>
      </div>
    );
  }

  const kpis = [
    { label: "Total Reminders", value: stats.total, icon: LayoutDashboard, color: "text-primary" },
    { label: "Sent", value: stats.sent, icon: Send, color: "text-[hsl(var(--success))]" },
    { label: "Failed", value: stats.failed, icon: AlertTriangle, color: "text-destructive" },
    { label: "Scheduled", value: stats.scheduled, icon: Clock, color: "text-[hsl(var(--warning))]" },
    { label: "Guest Reminders", value: stats.guestCount, icon: Users, color: "text-muted-foreground" },
    { label: "Success Rate", value: `${stats.successRate}%`, icon: TrendingUp, color: "text-primary" },
  ];

  return (
    <div>
      <div className="flex items-center gap-2 mb-6">
        <LayoutDashboard className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Dashboard</h1>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardHeader className="pb-2 pt-4 px-4">
              <div className="flex items-center gap-2">
                <k.icon className={`h-4 w-4 ${k.color}`} />
                <CardTitle className="text-xs font-medium text-muted-foreground">{k.label}</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <p className="text-2xl font-bold">{k.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Reminders Created — Last 7 Days</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={stats.recentActivity}>
              <XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} fontSize={12} />
              <YAxis allowDecimals={false} fontSize={12} />
              <Tooltip />
              <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
