import { useEffect, useState } from "react";
import { Settings, Key, Save, Loader2 } from "lucide-react";
import { adminAction } from "@/lib/useAdminAction";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

const SECRET_KEYS = [
  "ARKESEL_API_KEY",
  "RESEND_API_KEY",
  "FROM_EMAIL",
  "TURNSTILE_SITE_KEY",
  "TURNSTILE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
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
            <CardDescription>Manage API keys and credentials for third-party services.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y">
              {SECRET_KEYS.map((name) => {
                const { set, updated_at } = getSecretStatus(name);
                return (
                  <div key={name} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-col gap-0.5">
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
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingSecret(name);
                        setSecretValue("");
                      }}
                    >
                      Update
                    </Button>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Update Secret Modal */}
      <Dialog open={!!editingSecret} onOpenChange={(open) => !open && setEditingSecret(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update {editingSecret}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="secret-value">New Value</Label>
            <Input
              id="secret-value"
              type="password"
              placeholder="Enter new value..."
              value={secretValue}
              onChange={(e) => setSecretValue(e.target.value)}
              autoComplete="off"
            />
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
