import { useEffect, useState } from "react";
import { Shield } from "lucide-react";
import { adminAction } from "@/lib/useAdminAction";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

export default function GuestControls() {
  const { toast } = useToast();
  const [dailyLimit, setDailyLimit] = useState(2);
  const [captchaEnabled, setCaptchaEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminAction<{ settings: Record<string, any> }>("get_settings")
      .then(({ settings }) => {
        if (settings.guest_daily_limit !== undefined) setDailyLimit(Number(settings.guest_daily_limit));
        if (settings.captcha_enabled !== undefined) setCaptchaEnabled(Boolean(settings.captcha_enabled));
      })
      .finally(() => setLoading(false));
  }, []);

  const save = async (key: string, value: any) => {
    setSaving(true);
    try {
      await adminAction("update_setting", { key, value });
      toast({ title: "Setting saved" });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-6">
        <Shield className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Guest Controls</h1>
      </div>

      <div className="grid gap-6 max-w-xl">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daily Reminder Limit</CardTitle>
            <CardDescription>Maximum reminders a guest can create per day.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              <Input
                type="number"
                min={1}
                max={100}
                className="w-24"
                value={dailyLimit}
                onChange={(e) => setDailyLimit(Number(e.target.value))}
              />
              <Button size="sm" disabled={saving} onClick={() => save("guest_daily_limit", dailyLimit)}>
                Save
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Captcha Verification</CardTitle>
            <CardDescription>Require Cloudflare Turnstile captcha for guest submissions.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <Switch
                checked={captchaEnabled}
                onCheckedChange={(checked) => {
                  setCaptchaEnabled(checked);
                  save("captcha_enabled", checked);
                }}
              />
              <Label>{captchaEnabled ? "Enabled" : "Disabled"}</Label>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
