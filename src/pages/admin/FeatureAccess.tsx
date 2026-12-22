import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { adminAction } from "@/lib/useAdminAction";
import { Clock3, Loader2, Save, ShieldCheck, SlidersHorizontal } from "lucide-react";

type FeaturePolicy = {
  feature_key: string;
  display_name: string;
  description: string;
  feature_enabled: boolean;
  free_enabled: boolean;
  premium_enabled: boolean;
  free_duration_days: number | null;
  premium_duration_days: number | null;
  free_usage_limit: number | null;
  premium_usage_limit: number | null;
  free_max_goal_duration_days: number | null;
  premium_max_goal_duration_days: number | null;
  duration_start_mode: "first_use" | "registration";
  expiry_behavior: "block_new_generation" | "read_only";
  locked_screen_behavior: "show_upgrade" | "hide_feature";
  upgrade_message: string;
  updated_at: string;
};

type AuditEntry = {
  id: string;
  feature_key: string;
  action: string;
  actor_user_id: string | null;
  created_at: string;
  old_policy: Record<string, unknown> | null;
  new_policy: Record<string, unknown> | null;
};

const emptyToNumber = (value: string) => value.trim() === "" ? null : Number(value);
const numberToInput = (value: number | null) => value === null ? "" : String(value);

export default function FeatureAccess() {
  const { toast } = useToast();
  const [policies, setPolicies] = useState<FeaturePolicy[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<FeaturePolicy | null>(null);

  async function loadData() {
    setLoading(true);
    try {
      const [policyResult, auditResult] = await Promise.all([
        adminAction<{ policies: FeaturePolicy[] }>("list_feature_policies"),
        adminAction<{ audit: AuditEntry[] }>("list_feature_policy_audit", { limit: 12 }),
      ]);
      setPolicies(policyResult.policies ?? []);
      setAudit(auditResult.audit ?? []);
    } catch (error) {
      toast({
        title: "Unable to load feature access settings",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadData(); }, []);

  async function savePolicy() {
    if (!editing) return;
    setSaving(true);
    try {
      const { feature_key, ...fields } = editing;
      const result = await adminAction<{ policy: FeaturePolicy }>("update_feature_policy", {
        feature_key,
        ...fields,
      });
      setPolicies((current) => current.map((item) =>
        item.feature_key === feature_key ? result.policy : item
      ));
      setEditing(null);
      toast({ title: "Feature access policy saved" });
      const auditResult = await adminAction<{ audit: AuditEntry[] }>("list_feature_policy_audit", { limit: 12 });
      setAudit(auditResult.audit ?? []);
    } catch (error) {
      toast({
        title: "Unable to save policy",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <SlidersHorizontal className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-2xl font-bold">Feature Access Matrix</h1>
            <p className="text-sm text-muted-foreground">Central policies for Free and Premium feature access.</p>
          </div>
        </div>
        <Badge variant="outline">R1 · Configuration foundation</Badge>
      </div>

      <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
        <div className="flex items-center gap-2 font-medium"><ShieldCheck className="h-4 w-4" /> Existing access rules are unchanged</div>
        <p className="mt-1 text-muted-foreground">
          These policies configure the new entitlement service. Existing reminder, SMS, WhatsApp, wallet and subscription restrictions continue to use their current rules until a later, separately tested integration release.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Feature policies</CardTitle>
          <CardDescription>Configure global availability, tier access, duration and usage limits. A blank duration or limit means unlimited.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Feature</TableHead>
                <TableHead>Service</TableHead>
                <TableHead>Free</TableHead>
                <TableHead>Premium</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead className="text-right"> </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {policies.map((policy) => (
                <TableRow key={policy.feature_key}>
                  <TableCell className="min-w-[220px]">
                    <div className="font-medium">{policy.display_name}</div>
                    <div className="text-xs text-muted-foreground">{policy.feature_key}</div>
                  </TableCell>
                  <TableCell><Badge variant={policy.feature_enabled ? "default" : "secondary"}>{policy.feature_enabled ? "Enabled" : "Disabled"}</Badge></TableCell>
                  <TableCell><Badge variant={policy.free_enabled ? "outline" : "secondary"}>{policy.free_enabled ? "Allowed" : "Blocked"}</Badge></TableCell>
                  <TableCell><Badge variant={policy.premium_enabled ? "outline" : "secondary"}>{policy.premium_enabled ? "Allowed" : "Blocked"}</Badge></TableCell>
                  <TableCell className="text-sm">
                    <div>Free: {(policy.free_duration_days === null || policy.free_duration_days === 0) ? "Unlimited" : policy.free_duration_days + " days"}</div>
                    <div>Premium: {(policy.premium_duration_days === null || policy.premium_duration_days === 0) ? "Unlimited" : policy.premium_duration_days + " days"}</div>
                    {policy.feature_key === "ai.goal_planning" && <>
                      <div className="mt-1 border-t pt-1 font-medium">Maximum goal length</div>
                      <div>Free: {policy.free_max_goal_duration_days ?? "Unlimited"} days</div>
                      <div>Premium: {policy.premium_max_goal_duration_days ?? "Unlimited"} days</div>
                    </>}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => setEditing({ ...policy })}>Configure</Button>
                  </TableCell>
                </TableRow>
              ))}
              {policies.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">No feature policies have been seeded.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Clock3 className="h-4 w-4" /> Policy change history</CardTitle>
          <CardDescription>Recent administrator changes to feature access policies.</CardDescription>
        </CardHeader>
        <CardContent>
          {audit.length === 0 ? (
            <p className="text-sm text-muted-foreground">No policy changes recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {audit.map((entry) => (
                <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 last:border-0 last:pb-0">
                  <div>
                    <div className="text-sm font-medium">{entry.feature_key}</div>
                    <div className="text-xs text-muted-foreground">{entry.action} · {entry.actor_user_id ?? "System"}</div>
                  </div>
                  <div className="text-xs text-muted-foreground">{new Date(entry.created_at).toLocaleString()}</div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {editing && (
            <>
              <DialogHeader>
                <DialogTitle>Configure {editing.display_name}</DialogTitle>
                <DialogDescription>{editing.description}</DialogDescription>
              </DialogHeader>

              <div className="space-y-5 py-2">
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div><Label htmlFor="feature-enabled">Feature globally enabled</Label><p className="text-xs text-muted-foreground">Master switch for this feature in the new entitlement service.</p></div>
                  <Switch id="feature-enabled" checked={editing.feature_enabled} onCheckedChange={(value) => setEditing({ ...editing, feature_enabled: value })} />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <TierControls
                    title="Free access"
                    enabled={editing.free_enabled}
                    onEnabledChange={(value) => setEditing({ ...editing, free_enabled: value })}
                    duration={editing.free_duration_days}
                    onDurationChange={(value) => setEditing({ ...editing, free_duration_days: value })}
                    limit={editing.free_usage_limit}
                    onLimitChange={(value) => setEditing({ ...editing, free_usage_limit: value })}
                    maxGoalDuration={editing.feature_key === "ai.goal_planning" ? editing.free_max_goal_duration_days : undefined}
                    onMaxGoalDurationChange={editing.feature_key === "ai.goal_planning" ? (value) => setEditing({ ...editing, free_max_goal_duration_days: value }) : undefined}
                  />
                  <TierControls
                    title="Premium access"
                    enabled={editing.premium_enabled}
                    onEnabledChange={(value) => setEditing({ ...editing, premium_enabled: value })}
                    duration={editing.premium_duration_days}
                    onDurationChange={(value) => setEditing({ ...editing, premium_duration_days: value })}
                    limit={editing.premium_usage_limit}
                    onLimitChange={(value) => setEditing({ ...editing, premium_usage_limit: value })}
                    maxGoalDuration={editing.feature_key === "ai.goal_planning" ? editing.premium_max_goal_duration_days : undefined}
                    onMaxGoalDurationChange={editing.feature_key === "ai.goal_planning" ? (value) => setEditing({ ...editing, premium_max_goal_duration_days: value }) : undefined}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Duration starts</Label>
                    <Select value={editing.duration_start_mode} onValueChange={(value: "first_use" | "registration") => setEditing({ ...editing, duration_start_mode: value })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="first_use">On first use</SelectItem><SelectItem value="registration">On registration</SelectItem></SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>After expiry</Label>
                    <Select value={editing.expiry_behavior} onValueChange={(value: "block_new_generation" | "read_only") => setEditing({ ...editing, expiry_behavior: value })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="block_new_generation">Block new generation, retain history</SelectItem><SelectItem value="read_only">Read-only access</SelectItem></SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Locked feature behaviour</Label>
                    <Select value={editing.locked_screen_behavior} onValueChange={(value: "show_upgrade" | "hide_feature") => setEditing({ ...editing, locked_screen_behavior: value })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="show_upgrade">Show upgrade message</SelectItem><SelectItem value="hide_feature">Hide feature</SelectItem></SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="upgrade-message">Upgrade message</Label>
                    <Textarea id="upgrade-message" value={editing.upgrade_message} onChange={(event) => setEditing({ ...editing, upgrade_message: event.target.value })} rows={2} maxLength={500} />
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
                <Button onClick={savePolicy} disabled={saving}>
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  Save policy
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TierControls({
  title, enabled, onEnabledChange, duration, onDurationChange, limit, onLimitChange,
  maxGoalDuration, onMaxGoalDurationChange,
}: {
  title: string;
  enabled: boolean;
  onEnabledChange: (value: boolean) => void;
  duration: number | null;
  onDurationChange: (value: number | null) => void;
  limit: number | null;
  onLimitChange: (value: number | null) => void;
  maxGoalDuration?: number | null;
  onMaxGoalDurationChange?: (value: number | null) => void;
}) {
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex items-center justify-between">
        <Label>{title}</Label>
        <Switch checked={enabled} onCheckedChange={onEnabledChange} />
      </div>
      <div className="space-y-1">
        <Label>Access duration (days)</Label>
        <Input type="number" min="0" step="1" placeholder="Unlimited" value={numberToInput(duration)} onChange={(event) => onDurationChange(emptyToNumber(event.target.value))} />
        <p className="text-xs text-muted-foreground">Blank means unlimited.</p>
      </div>
      {onMaxGoalDurationChange && <div className="space-y-1">
        <Label>Maximum goal duration (days)</Label>
        <Input type="number" min="1" step="1" placeholder="Unlimited" value={numberToInput(maxGoalDuration ?? null)} onChange={(event) => onMaxGoalDurationChange(emptyToNumber(event.target.value))} />
        <p className="text-xs text-muted-foreground">Blank means no maximum. This is the length of one goal roadmap, not the user's access-window duration.</p>
      </div>}
      <div className="space-y-1">
        <Label>Usage limit</Label>
        <Input type="number" min="0" step="1" placeholder="Unlimited" value={numberToInput(limit)} onChange={(event) => onLimitChange(emptyToNumber(event.target.value))} />
        <p className="text-xs text-muted-foreground">Blank means unlimited. Zero blocks usage.</p>
      </div>
    </div>
  );
}
