import { useEffect, useState } from "react";
import { Settings, Key, Save, Loader2, CreditCard, ExternalLink, MessageSquare, Eye, EyeOff, Copy } from "lucide-react";
import { adminAction } from "@/lib/useAdminAction";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";

const SECRET_KEYS = [
  "ARKESEL_API_KEY",
  "ARKESEL_SCHEDULE_API_URL",
  "RESEND_API_KEY",
  "FROM_EMAIL",
  "TURNSTILE_SITE_KEY",
  "TURNSTILE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "PAYSTACK_PUBLIC_KEY",
  "PAYSTACK_SECRET_KEY",
  "PAYSTACK_WEBHOOK_SECRET",
];

interface AppSettings {
  sms_enabled: boolean;
  sms_sender_id: string;
  default_channel: string;
  user_sms_daily_limit: number;
  guest_sms_daily_limit: number;
  max_recipients_per_reminder: number;
}

interface SecretInfo {
  name: string;
  updated_at: string | null;
}

export default function Integrations() {
  const { toast } = useToast();

  // SMS settings state
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  // Secrets state
  const [secrets, setSecrets] = useState<SecretInfo[]>([]);
  const [loadingSecrets, setLoadingSecrets] = useState(true);
  const [editingSecret, setEditingSecret] = useState<string | null>(null);
  const [secretValue, setSecretValue] = useState("");
  const [savingSecret, setSavingSecret] = useState(false);
  const [revealedValues, setRevealedValues] = useState<Record<string, string | null>>({});
  const [revealingName, setRevealingName] = useState<string | null>(null);
  const [showValueInDialog, setShowValueInDialog] = useState(false);

  useEffect(() => {
    loadSettings();
    loadSecrets();
  }, []);

  async function loadSettings() {
    try {
      const res = await adminAction<{ settings: AppSettings }>("get_settings");
      setSettings(res.settings);
    } catch (err: any) {
      toast({ title: "Failed to load settings", description: err.message, variant: "destructive" });
    } finally {
      setLoadingSettings(false);
    }
  }

  async function loadSecrets() {
    try {
      const res = await adminAction<{ secrets: SecretInfo[] }>("list_secrets");
      setSecrets(res.secrets);
    } catch (err: any) {
      toast({ title: "Failed to load secrets", description: err.message, variant: "destructive" });
    } finally {
      setLoadingSecrets(false);
    }
  }

  async function saveSettings() {
    if (!settings) return;
    setSavingSettings(true);
    try {
      await adminAction("update_setting", {
        sms_enabled: settings.sms_enabled,
        sms_sender_id: settings.sms_sender_id,
        default_channel: settings.default_channel,
        user_sms_daily_limit: settings.user_sms_daily_limit,
        guest_sms_daily_limit: settings.guest_sms_daily_limit,
        max_recipients_per_reminder: settings.max_recipients_per_reminder,
      });
      toast({ title: "Settings saved" });
    } catch (err: any) {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
    } finally {
      setSavingSettings(false);
    }
  }

  async function saveSecret() {
    if (!editingSecret || !secretValue) return;
    setSavingSecret(true);
    try {
      await adminAction("upsert_secret", { name: editingSecret, value: secretValue });
      toast({ title: `${editingSecret} updated` });
      setEditingSecret(null);
      setSecretValue("");
      loadSecrets();
    } catch (err: any) {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
    } finally {
      setSavingSecret(false);
    }
  }

  async function revealSecret(name: string) {
    setRevealingName(name);
    try {
      const res = await adminAction<{ name: string; value: string | null }>("get_secret", { name });
      setRevealedValues((prev) => ({ ...prev, [name]: res.value }));
    } catch (err: any) {
      toast({ title: "Failed to reveal", description: err.message, variant: "destructive" });
    } finally {
      setRevealingName(null);
    }
  }

  function hideSecret(name: string) {
    setRevealedValues((prev) => {
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  async function copySecret(name: string) {
    let value = revealedValues[name];
    if (!value) {
      try {
        const res = await adminAction<{ value: string | null }>("get_secret", { name });
        value = res.value ?? "";
      } catch (err: any) {
        toast({ title: "Failed to copy", description: err.message, variant: "destructive" });
        return;
      }
    }
    if (!value) {
      toast({ title: "Nothing to copy", description: "Secret is empty." });
      return;
    }
    await navigator.clipboard.writeText(value);
    toast({ title: "Copied", description: `${name} copied to clipboard.` });
  }

  async function openEditor(name: string) {
    setEditingSecret(name);
    setShowValueInDialog(false);
    setSecretValue("");
    try {
      const res = await adminAction<{ value: string | null }>("get_secret", { name });
      if (res.value) setSecretValue(res.value);
    } catch {
      // silent; admin can still enter a new value
    }
  }

  function getSecretStatus(name: string): { set: boolean; updated_at: string | null } {
    const found = secrets.find((s) => s.name === name);
    return { set: !!found, updated_at: found?.updated_at ?? null };
  }

  if (loadingSettings || loadingSecrets) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-6">
        <Settings className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Integrations</h1>
      </div>

      <div className="grid gap-6 max-w-2xl">
        {/* Section A: SMS Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">SMS Settings</CardTitle>
            <CardDescription>Configure SMS delivery and channel defaults.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {settings && (
              <>
                <div className="flex items-center justify-between">
                  <Label htmlFor="sms-enabled">SMS Enabled</Label>
                  <Switch
                    id="sms-enabled"
                    checked={settings.sms_enabled}
                    onCheckedChange={(v) => setSettings({ ...settings, sms_enabled: v })}
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="sender-id">SMS Sender ID</Label>
                  <Input
                    id="sender-id"
                    value={settings.sms_sender_id}
                    onChange={(e) => setSettings({ ...settings, sms_sender_id: e.target.value })}
                    maxLength={11}
                  />
                </div>

                <div className="space-y-1">
                  <Label>Default Channel</Label>
                  <Select
                    value={settings.default_channel}
                    onValueChange={(v) => setSettings({ ...settings, default_channel: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="email">Email</SelectItem>
                      <SelectItem value="sms">SMS</SelectItem>
                      <SelectItem value="both">Both</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label htmlFor="user-sms-limit">User SMS Daily Limit</Label>
                    <Input
                      id="user-sms-limit"
                      type="number"
                      min={0}
                      value={settings.user_sms_daily_limit}
                      onChange={(e) => setSettings({ ...settings, user_sms_daily_limit: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="guest-sms-limit">Guest SMS Daily Limit</Label>
                    <Input
                      id="guest-sms-limit"
                      type="number"
                      min={0}
                      value={settings.guest_sms_daily_limit}
                      onChange={(e) => setSettings({ ...settings, guest_sms_daily_limit: Number(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="max-recipients">Max Recipients per Reminder</Label>
                  <Input
                    id="max-recipients"
                    type="number"
                    min={1}
                    value={settings.max_recipients_per_reminder}
                    onChange={(e) => setSettings({ ...settings, max_recipients_per_reminder: Number(e.target.value) })}
                  />
                </div>

                <Button onClick={saveSettings} disabled={savingSettings}>
                  <Save className="mr-2 h-4 w-4" />
                  {savingSettings ? "Saving..." : "Save Settings"}
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        {/* Section B: Integration Keys */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Integration Keys</CardTitle>
            <CardDescription>Manage API keys, credentials, and provider endpoints. For ARKESEL_SCHEDULE_API_URL, use the full Arkesel SMS V1 scheduling endpoint (default: https://sms.arkesel.com/sms/api).</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y">
              {SECRET_KEYS.map((name) => {
                const { set, updated_at } = getSecretStatus(name);
                const revealed = revealedValues[name];
                return (
                  <div key={name} className="flex items-start justify-between py-3 first:pt-0 last:pb-0 gap-3">
                    <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Key className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="text-sm font-medium">{name}</span>
                        <Badge variant={set ? "default" : "destructive"} className="text-xs">
                          {set ? "Set" : "Missing"}
                        </Badge>
                      </div>
                      {updated_at && (
                        <span className="text-xs text-muted-foreground ml-5.5">
                          Updated {new Date(updated_at).toLocaleDateString()}
                        </span>
                      )}
                      {revealed !== undefined && (
                        <div className="mt-2 ml-5.5">
                          <pre className="bg-muted rounded p-2 text-xs break-all whitespace-pre-wrap max-w-full">
                            {revealed || "(empty)"}
                          </pre>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {set && revealed === undefined && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => revealSecret(name)}
                          disabled={revealingName === name}
                          title="Reveal value"
                        >
                          {revealingName === name ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </Button>
                      )}
                      {set && revealed !== undefined && (
                        <>
                          <Button variant="ghost" size="sm" onClick={() => hideSecret(name)} title="Hide value">
                            <EyeOff className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => copySecret(name)} title="Copy value">
                            <Copy className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                      <Button variant="outline" size="sm" onClick={() => openEditor(name)}>
                        Update
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Section C: Test SMS */}
        <SmsTestPanel />

        {/* Section D: Paystack Test */}
        <PaystackTestPanel />
      </div>

      {/* Update Secret Modal */}
      <Dialog open={!!editingSecret} onOpenChange={(open) => !open && setEditingSecret(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update {editingSecret}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="secret-value">Value</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowValueInDialog((v) => !v)}
              >
                {showValueInDialog ? (
                  <><EyeOff className="mr-1 h-3.5 w-3.5" /> Hide</>
                ) : (
                  <><Eye className="mr-1 h-3.5 w-3.5" /> Show</>
                )}
              </Button>
            </div>
            <Input
              id="secret-value"
              type={showValueInDialog ? "text" : "password"}
              placeholder="Enter new value..."
              value={secretValue}
              onChange={(e) => setSecretValue(e.target.value)}
              autoComplete="off"
            />
            <p className="text-xs text-muted-foreground">
              Current value is pre-filled. Edit and save, or leave as-is to keep it.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingSecret(null)}>
              Cancel
            </Button>
            <Button onClick={saveSecret} disabled={savingSecret || !secretValue}>
              {savingSecret ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SmsTestPanel() {
  const { toast } = useToast();
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState("Test Reminder");
  const [smsMessage, setSmsMessage] = useState("This is a test SMS from RemGH.");
  const [useCurrentTime, setUseCurrentTime] = useState(true);
  const [timeValue, setTimeValue] = useState("");
  const [branded, setBranded] = useState(true);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const baseUrl = import.meta.env.VITE_SUPABASE_URL;

  async function handleSend() {
    if (!phone.trim() || !smsMessage.trim()) {
      toast({ title: "Missing fields", description: "Phone number and message are required.", variant: "destructive" });
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      const res = await fetch(`${baseUrl}/functions/v1/admin-test-sms`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          phone_number: phone.trim(),
          subject: subject.trim() || undefined,
          message: smsMessage.trim(),
          time: useCurrentTime ? undefined : timeValue || undefined,
          branded,
        }),
      });
      const data = await res.json();
      setResult(data);
      if (data.success) {
        toast({ title: "SMS sent", description: `Delivered to ${data.phone}` });
      } else {
        toast({ title: "SMS failed", description: data.error || "Unknown error", variant: "destructive" });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  // SMS preview
  const previewLines: string[] = [];
  if (branded) previewLines.push("RemGH Reminder:");
  if (subject.trim()) previewLines.push(subject.trim());
  previewLines.push(smsMessage || "(message)");
  previewLines.push(`Time: ${useCurrentTime ? "(current time)" : timeValue || "(not set)"}`);
  const previewText = previewLines.join("\n");
  const charCount = previewText.length;
  const segments = Math.ceil(charCount / 160) || 1;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-primary" />
          <CardTitle className="text-base">Test SMS</CardTitle>
        </div>
        <CardDescription>Send a test SMS via Arkesel to verify your integration.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="sms-phone">Phone Number *</Label>
          <Input id="sms-phone" placeholder="0241234567 or +233241234567" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>

        <div className="space-y-1">
          <Label htmlFor="sms-subject">Subject</Label>
          <Input id="sms-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>

        <div className="space-y-1">
          <Label htmlFor="sms-msg">Message *</Label>
          <Textarea id="sms-msg" value={smsMessage} onChange={(e) => setSmsMessage(e.target.value)} rows={3} />
        </div>

        <div className="flex items-center justify-between">
          <Label htmlFor="sms-current-time">Use current time</Label>
          <Switch id="sms-current-time" checked={useCurrentTime} onCheckedChange={setUseCurrentTime} />
        </div>

        {!useCurrentTime && (
          <div className="space-y-1">
            <Label htmlFor="sms-time">Time</Label>
            <Input id="sms-time" type="datetime-local" value={timeValue} onChange={(e) => setTimeValue(e.target.value)} />
          </div>
        )}

        <div className="flex items-center justify-between">
          <Label htmlFor="sms-branded">Include branding line</Label>
          <Switch id="sms-branded" checked={branded} onCheckedChange={setBranded} />
        </div>

        {/* Preview */}
        <div className="space-y-1">
          <Label>SMS Preview</Label>
          <pre className="bg-muted rounded p-3 text-xs whitespace-pre-wrap">{previewText}</pre>
          <p className={`text-xs ${charCount > 160 ? "text-destructive" : "text-muted-foreground"}`}>
            {charCount} characters · {segments} segment{segments > 1 ? "s" : ""}
            {charCount > 160 && " ⚠ Multi-segment"}
          </p>
        </div>

        <Button onClick={handleSend} disabled={loading || !phone.trim() || !smsMessage.trim()}>
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MessageSquare className="mr-2 h-4 w-4" />}
          {loading ? "Sending..." : "Send Test SMS"}
        </Button>

        {result && (
          <>
            <Separator />
            <div className="space-y-1">
              <Label>Response</Label>
              <Badge variant={result.success ? "default" : "destructive"}>{result.success ? "Sent" : "Failed"}</Badge>
              <pre className="bg-muted rounded p-3 text-xs overflow-auto max-h-48 whitespace-pre-wrap mt-2">
                {JSON.stringify(result, null, 2)}
              </pre>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function PaystackTestPanel() {
  const { toast } = useToast();
  const { session } = useAuth();
  const [amount, setAmount] = useState("1");
  const [email, setEmail] = useState("");
  const [reference, setReference] = useState("");
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    if (session?.user?.email) setEmail(session.user.email);
  }, [session]);

  const baseUrl = import.meta.env.VITE_SUPABASE_URL;

  async function handleInitiate() {
    setLoading(true);
    setResult(null);
    try {
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      const res = await fetch(`${baseUrl}/functions/v1/paystack-initiate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ amount_ghs: parseFloat(amount), email }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        toast({ title: "Initiate failed", description: data.error, variant: "destructive" });
        setResult(data);
      } else {
        setReference(data.reference);
        setResult(data);
        toast({ title: "Payment initiated", description: `Ref: ${data.reference}` });
        window.open(data.authorization_url, "_blank");
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify() {
    if (!reference) {
      toast({ title: "No reference", description: "Start a test payment first.", variant: "destructive" });
      return;
    }
    setVerifying(true);
    setResult(null);
    try {
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      const res = await fetch(`${baseUrl}/functions/v1/paystack-verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reference }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        toast({ title: "Verify failed", description: data.error, variant: "destructive" });
      }
      setResult(data);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setVerifying(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-primary" />
          <CardTitle className="text-base">Paystack Test</CardTitle>
        </div>
        <CardDescription>Initialize and verify test transactions.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="ps-amount">Amount (GHS)</Label>
            <Input id="ps-amount" type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ps-email">Email</Label>
            <Input id="ps-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="test@example.com" />
          </div>
        </div>

        <div className="flex gap-2">
          <Button onClick={handleInitiate} disabled={loading || !email || !amount}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ExternalLink className="mr-2 h-4 w-4" />}
            {loading ? "Initiating..." : "Start Test Payment"}
          </Button>
          <Button variant="outline" onClick={handleVerify} disabled={verifying || !reference}>
            {verifying ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {verifying ? "Verifying..." : "Verify Last Payment"}
          </Button>
        </div>

        {reference && (
          <div className="text-sm">
            <span className="text-muted-foreground">Last Reference: </span>
            <code className="bg-muted px-1.5 py-0.5 rounded text-xs">{reference}</code>
          </div>
        )}

        {result && (
          <>
            <Separator />
            <div className="space-y-1">
              <Label>Response</Label>
              {result.status && (
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm text-muted-foreground">Status:</span>
                  <Badge variant={result.status === "success" ? "default" : "secondary"}>{result.status}</Badge>
                </div>
              )}
              <pre className="bg-muted rounded p-3 text-xs overflow-auto max-h-48 whitespace-pre-wrap">
                {JSON.stringify(result, null, 2)}
              </pre>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
