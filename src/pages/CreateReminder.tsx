import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useUserPlan } from "@/hooks/useUserPlan";
import { getGuestId } from "@/lib/guest";
import Turnstile from "@/components/Turnstile";
import EmailTagInput from "@/components/EmailTagInput";
import ChannelGateModal from "@/components/ChannelGateModal";
import ProfileCompletionPrompt from "@/components/ProfileCompletionPrompt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { CalendarIcon, Clock, Bell, Send, Mail, Phone, Lock, Sparkles, AlertTriangle } from "lucide-react";
import AppHeader from "@/components/AppHeader";

const TIMEZONES = [
  { value: "Africa/Accra", label: "Africa/Accra (GMT)" },
  { value: "America/New_York", label: "America/New_York (EST)" },
  { value: "America/Chicago", label: "America/Chicago (CST)" },
  { value: "America/Denver", label: "America/Denver (MST)" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles (PST)" },
  { value: "Europe/London", label: "Europe/London (GMT)" },
  { value: "Europe/Paris", label: "Europe/Paris (CET)" },
  { value: "Asia/Tokyo", label: "Asia/Tokyo (JST)" },
  { value: "Asia/Shanghai", label: "Asia/Shanghai (CST)" },
  { value: "Australia/Sydney", label: "Australia/Sydney (AEST)" },
];

const DRAFT_KEY = "reminder_draft";

function saveDraft(draft: Record<string, any>) {
  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

function loadDraft(): Record<string, any> | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function clearDraft() {
  localStorage.removeItem(DRAFT_KEY);
}

function normalizePhoneDisplay(raw: string): string {
  return raw.replace(/[\s\-()]/g, "");
}

export default function CreateReminder() {
  const { user } = useAuth();
  const { plan, limits, isGuest, isPremium } = useUserPlan();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [emailRecipients, setEmailRecipients] = useState<string[]>(user?.email ? [user.email] : []);
  const [smsRecipients, setSmsRecipients] = useState<string[]>([]);
  const [smsInput, setSmsInput] = useState("");
  const [date, setDate] = useState<Date>();
  const [time, setTime] = useState("09:00");
  const [timezone, setTimezone] = useState("Africa/Accra");
  const [repeatType, setRepeatType] = useState("none");
  const [priority, setPriority] = useState("normal");
  const [channelEmail, setChannelEmail] = useState(true);
  const [channelSms, setChannelSms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaSiteKey, setCaptchaSiteKey] = useState("");
  const [gateModal, setGateModal] = useState<{ open: boolean; variant: "guest" | "upgrade" }>({ open: false, variant: "guest" });
  const [walletBalance, setWalletBalance] = useState<number | null>(null);

  // Restore draft on mount
  useEffect(() => {
    const draft = loadDraft();
    if (draft) {
      if (draft.title) setTitle(draft.title);
      if (draft.message) setMessage(draft.message);
      if (draft.emailRecipients) setEmailRecipients(draft.emailRecipients);
      if (draft.smsRecipients) setSmsRecipients(draft.smsRecipients);
      if (draft.date) setDate(new Date(draft.date));
      if (draft.time) setTime(draft.time);
      if (draft.timezone) setTimezone(draft.timezone);
      if (draft.repeatType) setRepeatType(draft.repeatType);
      if (draft.priority) setPriority(draft.priority);
      if (draft.channelEmail !== undefined) setChannelEmail(draft.channelEmail);
      if (draft.channelSms !== undefined) setChannelSms(draft.channelSms);
      clearDraft();
      toast({ title: "Draft restored", description: "Your reminder draft has been restored." });
    }
  }, []);

  useEffect(() => {
    if (!isGuest) return;
    supabase.functions.invoke("get-captcha-config").then(({ data }) => {
      if (data?.siteKey) setCaptchaSiteKey(data.siteKey);
    });
  }, [isGuest]);

  useEffect(() => {
    if (user?.email && emailRecipients.length === 0) setEmailRecipients([user.email]);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    supabase.from("user_wallets").select("balance").eq("user_id", user.id).maybeSingle()
      .then(({ data }) => setWalletBalance(data?.balance ?? 0));
  }, [user]);

  useEffect(() => {
    if (!limits.allowRecurring && repeatType !== "none") setRepeatType("none");
  }, [limits.allowRecurring]);

  const handleSmsToggle = (checked: boolean) => {
    if (checked) {
      if (isGuest) { setGateModal({ open: true, variant: "guest" }); return; }
      if (!isPremium) { setGateModal({ open: true, variant: "upgrade" }); return; }
    }
    setChannelSms(checked);
  };

  const handleGateAction = () => {
    setGateModal({ open: false, variant: gateModal.variant });
    if (gateModal.variant === "guest") {
      saveDraft({ title, message, emailRecipients, smsRecipients, date: date?.toISOString(), time, timezone, repeatType, priority, channelEmail, channelSms: false });
      navigate("/auth");
    } else {
      navigate("/upgrade");
    }
  };

  const addSmsRecipient = () => {
    const trimmed = smsInput.trim();
    if (!trimmed) return;
    const phones = trimmed.split(",").map(p => p.trim()).filter(Boolean);
    const newRecipients = [...smsRecipients];
    for (const p of phones) {
      const normalized = normalizePhoneDisplay(p);
      if (normalized && !newRecipients.includes(normalized)) newRecipients.push(normalized);
    }
    setSmsRecipients(newRecipients);
    setSmsInput("");
  };

  const removeSmsRecipient = (idx: number) => {
    setSmsRecipients(prev => prev.filter((_, i) => i !== idx));
  };

  // SMS cost calc
  const smsCharCount = (() => {
    if (!channelSms) return 0;
    const brandingLine = isPremium ? "" : "RemGH Reminder:\n";
    const preview = `${brandingLine}${title ? title + "\n" : ""}${message}\nTime: (scheduled time)`;
    return preview.length;
  })();
  const smsSegments = Math.ceil(smsCharCount / 120) || 1;
  const smsEstimatedCredits = smsSegments * (smsRecipients.length || 1);
  const hasEnoughCredits = walletBalance !== null && walletBalance >= smsEstimatedCredits;

  const handleSchedule = async () => {
    if (!channelEmail && !channelSms) {
      toast({ title: "No channel", description: "Select at least one delivery channel.", variant: "destructive" });
      return;
    }
    if (!title || !date || !time) {
      toast({ title: "Missing fields", description: "Please fill in title, date, and time.", variant: "destructive" });
      return;
    }
    if (channelEmail && emailRecipients.length === 0) {
      toast({ title: "Missing email recipients", description: "Add at least one email recipient.", variant: "destructive" });
      return;
    }
    if (channelSms && smsRecipients.length === 0) {
      toast({ title: "Missing SMS recipients", description: "Add at least one phone number.", variant: "destructive" });
      return;
    }
    if (isGuest && !captchaToken) {
      toast({ title: "Captcha required", description: "Please complete the captcha verification.", variant: "destructive" });
      return;
    }

    setLoading(true);
    const [hours, minutes] = time.split(":").map(Number);
    const scheduledDate = new Date(date);
    scheduledDate.setHours(hours, minutes, 0, 0);

    const channels: string[] = [];
    if (channelEmail) channels.push("email");
    if (channelSms) channels.push("sms");

    try {
      const res = await supabase.functions.invoke("create-reminder", {
        body: {
          title,
          message,
          delivery_channels: channels,
          email_recipients: channelEmail ? emailRecipients : [],
          sms_recipients: channelSms ? smsRecipients : [],
          scheduled_datetime: scheduledDate.toISOString(),
          timezone,
          repeat_type: repeatType,
          priority,
          guest_id: isGuest ? getGuestId() : undefined,
          captcha_token: isGuest ? captchaToken : undefined,
        },
      });

      if (res.error) throw res.error;
      if (res.data?.error) {
        toast({ title: "Error", description: res.data.error, variant: "destructive" });
        setLoading(false);
        return;
      }

      const successMsg = channelSms
        ? "Submitted for approval. SMS credits will be deducted only after approval and successful sending."
        : undefined;

      navigate("/success", { state: { title, scheduledDate: scheduledDate.toISOString(), pendingApproval: channelSms, successMessage: successMsg } });
    } catch (err: any) {
      toast({ title: "Error", description: err.message || "Could not create reminder.", variant: "destructive" });
    }
    setLoading(false);
  };

  const handleTestEmail = async () => {
    if (emailRecipients.length === 0) {
      toast({ title: "Missing email", description: "Please add at least one email address.", variant: "destructive" });
      return;
    }
    if (isGuest && !captchaToken) {
      toast({ title: "Captcha required", description: "Please complete the captcha.", variant: "destructive" });
      return;
    }
    try {
      const res = await supabase.functions.invoke("send-test-email", {
        body: { emails: emailRecipients, title, message, is_guest: isGuest, captcha_token: isGuest ? captchaToken : undefined },
      });
      if (res.error) throw res.error;
      if (res.data?.error) { toast({ title: "Email failed", description: res.data.error, variant: "destructive" }); return; }
      const failedCount = res.data?.results?.filter((r: any) => r.status === "failed").length ?? 0;
      if (failedCount > 0) {
        toast({ title: "Partial success", description: `${failedCount} email(s) failed to send.`, variant: "destructive" });
      } else {
        toast({ title: "Test sent!", description: `Sent to ${emailRecipients.length} recipient(s). Check inbox.` });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message || "Could not send test email.", variant: "destructive" });
    }
  };

  const upgradeBanner = isGuest
    ? { text: "Sign up to unlock recurring reminders, SMS & more recipients.", action: "Sign Up Free", href: "/auth" }
    : plan === "free"
    ? { text: "Upgrade to Premium for SMS, unlimited reminders & recipients.", action: "Upgrade", href: "/upgrade" }
    : null;

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-lg px-4 py-8">
        {upgradeBanner && (
          <Alert className="mb-4 border-primary/20 bg-primary/5">
            <Sparkles className="h-4 w-4 text-primary" />
            <AlertDescription className="flex items-center justify-between">
              <span className="text-sm">{upgradeBanner.text}</span>
              <Button size="sm" variant="outline" className="ml-3 shrink-0" onClick={() => navigate(upgradeBanner.href)}>
                {upgradeBanner.action}
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <Card className="shadow-lg">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-primary" />
              <CardTitle>Create Reminder</CardTitle>
            </div>
            <CardDescription>We'll send a notification at the scheduled time.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ProfileCompletionPrompt />

            {/* Title */}
            <div className="space-y-2">
              <Label htmlFor="title">Reminder Title *</Label>
              <Input id="title" placeholder="e.g. Team meeting follow-up" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>

            {/* Message */}
            <div className="space-y-2">
              <Label htmlFor="message">Message</Label>
              <Textarea id="message" placeholder="Write your reminder message..." value={message} onChange={(e) => setMessage(e.target.value)} rows={3} />
            </div>

            {/* Delivery Channels */}
            <div className="space-y-3">
              <Label>Delivery Channels *</Label>
              <div className="flex gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <Checkbox checked={channelEmail} onCheckedChange={(v) => setChannelEmail(!!v)} />
                  <Mail className="h-4 w-4" />
                  <span className="text-sm font-medium">Email</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer" onClick={(e) => {
                  if (!isPremium && !channelSms) { e.preventDefault(); handleSmsToggle(true); }
                }}>
                  <Checkbox
                    checked={channelSms}
                    onCheckedChange={(v) => handleSmsToggle(!!v)}
                    disabled={false}
                  />
                  <Phone className="h-4 w-4" />
                  <span className="text-sm font-medium">SMS</span>
                  {!isPremium && <Lock className="h-3 w-3 text-muted-foreground" />}
                </label>
              </div>
              {isGuest && (
                <p className="text-xs text-muted-foreground">SMS requires an account. <button type="button" className="text-primary hover:underline" onClick={() => setGateModal({ open: true, variant: "guest" })}>Sign up</button></p>
              )}
              {!isGuest && !isPremium && (
                <p className="text-xs text-muted-foreground">SMS available on Premium plan. <button type="button" className="text-primary hover:underline" onClick={() => navigate("/upgrade")}>Upgrade</button></p>
              )}
            </div>

            {/* Email Recipients */}
            {channelEmail && (
              <div className="space-y-2">
                <Label>Email Recipients * {limits.maxRecipients !== Infinity && <span className="text-muted-foreground font-normal">(max {limits.maxRecipients})</span>}</Label>
                <EmailTagInput emails={emailRecipients} onChange={setEmailRecipients} placeholder="recipient@example.com" maxRecipients={limits.maxRecipients} />
              </div>
            )}

            {/* SMS Recipients */}
            {channelSms && (
              <div className="space-y-2">
                <Label>SMS Recipients *</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="024XXXXXXX"
                    value={smsInput}
                    onChange={(e) => setSmsInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSmsRecipient(); } }}
                  />
                  <Button type="button" variant="outline" size="sm" onClick={addSmsRecipient}>Add</Button>
                </div>
                {smsRecipients.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {smsRecipients.map((p, i) => (
                      <span key={i} className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-xs font-medium">
                        {p}
                        <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => removeSmsRecipient(i)}>×</button>
                      </span>
                    ))}
                  </div>
                )}
                {/* SMS Cost Display */}
                <div className="space-y-1">
                  <p className={cn("text-xs", smsCharCount > 120 ? "text-destructive" : "text-muted-foreground")}>
                    {smsCharCount} chars · {smsSegments} segment{smsSegments > 1 ? "s" : ""} · {smsRecipients.length || 1} recipient{(smsRecipients.length || 1) > 1 ? "s" : ""} · <strong>{smsEstimatedCredits} credit{smsEstimatedCredits > 1 ? "s" : ""}</strong>
                    {walletBalance !== null && <span className="ml-1">(balance: {walletBalance})</span>}
                  </p>
                  <p className="text-xs text-muted-foreground italic">
                    Estimated cost (charged only after approval & successful send): {smsEstimatedCredits} credits
                  </p>
                  {walletBalance !== null && !hasEnoughCredits && (
                    <Alert className="border-destructive/50 bg-destructive/5 py-2">
                      <AlertTriangle className="h-3 w-3 text-destructive" />
                      <AlertDescription className="text-xs flex items-center justify-between">
                        <span>Insufficient credits. Need {smsEstimatedCredits}, have {walletBalance}.</span>
                        <Button size="sm" variant="outline" className="ml-2 h-6 text-xs" onClick={() => navigate("/wallet")}>Top Up</Button>
                      </AlertDescription>
                    </Alert>
                  )}
                </div>
              </div>
            )}

            {/* Date & Time */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Date *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal h-12", !date && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {date ? format(date, "PPP") : "Pick date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={date} onSelect={setDate} initialFocus className="p-3 pointer-events-auto" disabled={(d) => d < new Date(new Date().setHours(0, 0, 0, 0))} />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label htmlFor="time">Time *</Label>
                <div className="relative">
                  <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input id="time" type="time" className="pl-9 pr-4 h-12" value={time} onChange={(e) => setTime(e.target.value)} />
                </div>
              </div>
            </div>

            {/* Timezone */}
            <div className="space-y-2">
              <Label>Timezone</Label>
              <Select value={timezone} onValueChange={setTimezone}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TIMEZONES.map((tz) => (
                    <SelectItem key={tz.value} value={tz.value}>{tz.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Repeat */}
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                Repeat
                {!limits.allowRecurring && <Lock className="h-3 w-3 text-muted-foreground" />}
              </Label>
              {limits.allowRecurring ? (
                <Select value={repeatType} onValueChange={setRepeatType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-sm text-muted-foreground py-2 px-3 border rounded-md bg-muted/50">
                  Recurring reminders require {isGuest ? "an account" : "a Premium plan"}.{" "}
                  <button type="button" className="text-primary hover:underline" onClick={() => navigate(isGuest ? "/auth" : "/upgrade")}>
                    {isGuest ? "Sign up" : "Upgrade"}
                  </button>
                </p>
              )}
            </div>

            {/* Priority */}
            <div className="space-y-2">
              <Label>Priority</Label>
              <ToggleGroup type="single" value={priority} onValueChange={(v) => v && setPriority(v)} variant="outline" className="justify-start">
                <ToggleGroupItem value="low" className="data-[state=on]:bg-muted data-[state=on]:text-foreground">Low</ToggleGroupItem>
                <ToggleGroupItem value="normal" className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">Normal</ToggleGroupItem>
                <ToggleGroupItem value="high" className="data-[state=on]:bg-destructive data-[state=on]:text-destructive-foreground">High</ToggleGroupItem>
              </ToggleGroup>
            </div>

            {/* Guest delay notice */}
            {isGuest && (
              <p className="text-xs text-muted-foreground bg-muted/50 rounded-md px-3 py-2">
                ⏱ Guest reminders have a 2-minute sending delay. Sign up to remove it.
              </p>
            )}

            {/* Captcha for guests */}
            {isGuest && captchaSiteKey && (
              <div className="space-y-2">
                <Label>Verify you're human</Label>
                <Turnstile siteKey={captchaSiteKey} onVerify={setCaptchaToken} onExpire={() => setCaptchaToken(null)} />
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-3 pt-2">
              <Button onClick={handleSchedule} disabled={loading} className="flex-1">
                <Send className="mr-2 h-4 w-4" />
                {loading ? "Submitting..." : channelSms ? "Submit for Approval" : "Schedule Reminder"}
              </Button>
              {channelEmail && (
                <Button variant="outline" onClick={handleTestEmail}>
                  Test Email
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </main>

      <ChannelGateModal
        open={gateModal.open}
        onClose={() => setGateModal({ ...gateModal, open: false })}
        variant={gateModal.variant}
        onAction={handleGateAction}
      />
    </div>
  );
}
