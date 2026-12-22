import { useEffect, useState } from "react";
import { Activity, Bot, RefreshCw, Save, ShieldAlert, Loader2 } from "lucide-react";
import { adminAction } from "@/lib/useAdminAction";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

type GatewaySettings = {
  enabled: boolean;
  default_model: string;
  max_output_tokens: number;
  max_input_characters: number;
  max_requests_per_user_month: number;
  max_requests_per_user_day: number;
  max_requests_global_day: number;
};

type UsageRow = {
  id: string;
  user_id: string;
  feature_key: string;
  prompt_key: string;
  model: string;
  status: string;
  input_tokens: number | null;
  output_tokens: number | null;
  latency_ms: number | null;
  error_code: string | null;
  created_at: string;
};

const defaults: GatewaySettings = {
  enabled: false,
  default_model: "google/gemini-3.1-flash-lite",
  max_output_tokens: 1800,
  max_input_characters: 12000,
  max_requests_per_user_month: 30,
  max_requests_per_user_day: 5,
  max_requests_global_day: 500,
};

export default function AiGatewayAdmin() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<GatewaySettings>(defaults);
  const [usage, setUsage] = useState<UsageRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [config, ledger] = await Promise.all([
        adminAction<{ settings: GatewaySettings }>("get_ai_gateway_settings"),
        adminAction<{ usage: UsageRow[]; total_requests: number }>("list_ai_usage", { limit: 100 }),
      ]);
      setSettings(config.settings);
      setUsage(ledger.usage ?? []);
      setTotal(ledger.total_requests ?? 0);
    } catch (error: any) {
      toast({ title: "Could not load AI gateway", description: error.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function save() {
    setSaving(true);
    try {
      const result = await adminAction<{ settings: GatewaySettings }>("update_ai_gateway_settings", settings);
      setSettings(result.settings);
      toast({ title: "AI gateway settings saved" });
      await load();
    } catch (error: any) {
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  function numberField(key: keyof GatewaySettings, label: string, min: number, max: number, hint: string) {
    return (
      <div className="space-y-1">
        <Label>{label}</Label>
        <Input type="number" min={min} max={max} step={1}
          value={Number(settings[key])}
          onChange={(event) => setSettings((current) => ({ ...current, [key]: Number(event.target.value) }))} />
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
    );
  }

  if (loading) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin" /></div>;

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bot className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-2xl font-bold">AI Gateway</h1>
            <p className="text-sm text-muted-foreground">Lovable-managed AI, central controls and request monitoring.</p>
          </div>
        </div>
        <Button variant="outline" onClick={load}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><ShieldAlert className="h-4 w-4" />Gateway controls</CardTitle>
          <CardDescription>These controls apply to all RemGH AI features. The master switch is off by default.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between rounded-lg border p-4">
            <div>
              <p className="font-medium">Enable RemGH AI</p>
              <p className="text-sm text-muted-foreground">Turn off immediately to block all new AI requests.</p>
            </div>
            <Switch checked={settings.enabled} onCheckedChange={(enabled) => setSettings({ ...settings, enabled })} />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1">
              <Label>Default model</Label>
              <Select value={settings.default_model} onValueChange={(default_model) => setSettings({ ...settings, default_model })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="google/gemini-3.1-flash-lite">Gemini 3.1 Flash Lite — lower-cost default</SelectItem>
                  <SelectItem value="google/gemini-3.8-flash">Gemini 3.8 Flash — higher capability</SelectItem>
                  <SelectItem value="openai/gpt-6-luna">GPT-6 Luna — general-purpose</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {numberField("max_output_tokens", "Maximum output tokens", 128, 8192, "Caps the response size per AI request.")}
            {numberField("max_input_characters", "Maximum input characters", 500, 100000, "Rejects oversized user input before calling Lovable AI.")}
            {numberField("max_requests_per_user_day", "Requests per user per day", 0, 10000, "Zero blocks all user requests.")}
            {numberField("max_requests_per_user_month", "Requests per user per month", 0, 100000, "Zero blocks all user requests.")}
            {numberField("max_requests_global_day", "Global requests per day", 0, 1000000, "Workspace-wide RemGH safety cap.")}
          </div>
          <div className="flex justify-end">
            <Button onClick={save} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save AI controls
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Lovable manages the project AI credential. No OpenAI, Google or Anthropic API key is required.
            Actual AI credit usage is measured by Lovable and is not converted into currency in this ledger.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><Activity className="h-4 w-4" />AI request ledger</CardTitle>
          <CardDescription>{total} recorded requests. Only operational metadata is stored; user prompts and generated answers are not saved here.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Feature</th><th className="py-2 pr-3">Model</th>
                <th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Tokens in/out</th><th className="py-2 pr-3">Time</th><th className="py-2">Error</th>
              </tr></thead>
              <tbody>
                {usage.map((row) => (
                  <tr key={row.id} className="border-b last:border-0">
                    <td className="py-2 pr-3 whitespace-nowrap">{new Date(row.created_at).toLocaleString()}</td>
                    <td className="py-2 pr-3">{row.feature_key.replace("ai.", "")}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{row.model}</td>
                    <td className="py-2 pr-3"><Badge variant={row.status === "succeeded" ? "default" : row.status === "pending" ? "secondary" : "destructive"}>{row.status}</Badge></td>
                    <td className="py-2 pr-3 tabular-nums">{row.input_tokens ?? "—"} / {row.output_tokens ?? "—"}</td>
                    <td className="py-2 pr-3 tabular-nums">{row.latency_ms === null ? "—" : `${row.latency_ms} ms`}</td>
                    <td className="py-2 text-muted-foreground">{row.error_code ?? "—"}</td>
                  </tr>
                ))}
                {usage.length === 0 && <tr><td colSpan={7} className="py-8 text-center text-muted-foreground">No AI requests recorded yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
