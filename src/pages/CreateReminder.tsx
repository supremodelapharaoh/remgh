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
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { CalendarIcon, Clock, Bell, Send, Mail, MessageSquare, Phone, Lock, Sparkles, Wallet, AlertTriangle } from "lucide-react";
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

type Channel = "email" | "sms" | "whatsapp";

export default function CreateReminder() {
  const { user } = useAuth();
  const { plan, limits, isGuest, isPremium } = useUserPlan();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [emails, setEmails] = useState<string[]>(user?.email ? [user.email] : []);
  const [date, setDate] = useState<Date>();
  const [time, setTime] = useState("09:00");
  const [timezone, setTimezone] = useState("Africa/Accra");
  const [repeatType, setRepeatType] = useState("none");
  const [priority, setPriority] = useState("normal");
  const [channel, setChannel] = useState<Channel>("email");
  const [phoneNumber, setPhoneNumber] = useState("");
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
      if (draft.emails) setEmails(draft.emails);
      if (draft.date) setDate(new Date(draft.date));
      if (draft.time) setTime(draft.time);
      if (draft.timezone) setTimezone(draft.timezone);
      if (draft.repeatType) setRepeatType(draft.repeatType);
      if (draft.priority) setPriority(draft.priority);
      if (draft.channel) setChannel(draft.channel);
      if (draft.phoneNumber) setPhoneNumber(draft.phoneNumber);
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
    if (user?.email && emails.length === 0) setEmails([user.email]);
  }, [user]);

  // Load wallet balance for SMS cost display
  useEffect(() => {
    if (!user) return;
    supabase.from("user_wallets").select("balance").eq("user_id", user.id).maybeSingle()
      .then(({ data }) => setWalletBalance(data?.balance ?? 0));
  }, [user]);

  // Force recurring off for guests
  useEffect(() => {
    if (!limits.allowRecurring && repeatType !== "none") {
      setRepeatType("none");
    }
  }, [limits.allowRecurring]);

  const canUseChannel = (ch: Channel): boolean => {
    if (ch === "email") return true;
    return limits.allowSms;
  };

  const handleChannelSelect = (ch: Channel) => {
    if (ch === "email") {
      setChannel("email");
      return;
    }
    if (isGuest) {
      setGateModal({ open: true, variant: "guest" });
      return;
    }
    if (!isPremium) {
      setGateModal({ open: true, variant: "upgrade" });
      return;
    }
    setChannel(ch);
  };

  const handleGateAction = () => {
    setGateModal({ open: false, variant: gateModal.variant });
    if (gateModal.variant === "guest") {
      saveDraft({
        title, message, emails, date: date?.toISOString(), time, timezone, repeatType, priority, channel: "email", phoneNumber,
      });
      navigate("/auth");
    } else {
      navigate("/upgrade");
    }
  };

  const handleSchedule = async () => {
    if (!title || emails.length === 0 || !date || !time) {
      toast({ title: "Missing fields", description: "Please fill in all required fields.", variant: "destructive" });
      return;
    }

    if ((channel === "sms" || channel === "whatsapp") && !phoneNumber.trim()) {
      toast({ title: "Phone required", description: "Please enter a phone number for SMS/WhatsApp delivery.", variant: "destructive" });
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

    try {
      const res = await supabase.functions.invoke("create-reminder", {
        body: {
          title,
          message,
          emails,
          scheduled_datetime: scheduledDate.toISOString(),
          timezone,
          repeat_type: repeatType,
          priority,
          channel,
          phone_number: (channel === "sms" || channel === "whatsapp") ? phoneNumber.trim() : undefined,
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

      navigate("/success", { state: { title, scheduledDate: scheduledDate.toISOString() } });
    } catch (err: any) {
      toast({ title: "Error", description: err.message || "Could not create reminder.", variant: "destructive" });
    }
    setLoading(false);
  };

  const handleTestEmail = async () => {
    if (emails.length === 0) {
      toast({ title: "Missing email", description: "Please add at least one email address.", variant: "destructive" });
      return;
    }
    if (isGuest && !captchaToken) {
      toast({ title: "Captcha required", description: "Please complete the captcha.", variant: "destructive" });
      return;
    }
    try {
      const res = await supabase.functions.invoke("send-test-email", {
        body: { emails, title, message, is_guest: isGuest, captcha_token: isGuest ? captchaToken : undefined },
      });
      if (res.error) throw res.error;
      if (res.data?.error) {
        toast({ title: "Email failed", description: res.data.error, variant: "destructive" });
        return;
      }
      const failedCount = res.data?.results?.filter((r: any) => r.status === "failed").length ?? 0;
      if (failedCount > 0) {
        toast({ title: "Partial success", description: `${failedCount} email(s) failed to send.`, variant: "destructive" });
      } else {
        toast({ title: "Test sent!", description: `Sent to ${emails.length} recipient(s). Check inbox.` });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message || "Could not send test email.", variant: "destructive" });
    }
  };

  const channelOptions: { value: Channel; label: string; icon: React.ReactNode }[] = [
    { value: "email", label: "Email", icon: <Mail className="h-4 w-4" /> },
    { value: "sms", label: "SMS", icon: <Phone className="h-4 w-4" /> },
    { value: "whatsapp", label: "WhatsApp", icon: <MessageSquare className="h-4 w-4" /> },
  ];

  const upgradeBanner = isGuest
    ? { text: "Sign up to unlock recurring reminders, SMS & more recipients.", action: "Sign Up Free", href: "/auth" }
    : plan === "free"
    ? { text: "Upgrade to Premium for SMS, WhatsApp, unlimited reminders & recipients.", action: "Upgrade", href: "/upgrade" }
    : null;

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-lg px-4 py-8">
        {/* Upgrade banner */}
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
              {(channel === "sms" || channel === "whatsapp") && (() => {
                const brandingLine = isPremium ? "" : "RemGH Reminder:\n";
                const preview = `${brandingLine}${title ? title + "\n" : ""}${message}\nTime: (scheduled time)`;
                const charCount = preview.length;
                const segments = Math.ceil(charCount / 120) || 1;
                const recipientCount = emails.length || 1;
                const totalCredits = segments * recipientCount;
                const hasEnough = walletBalance !== null && walletBalance >= totalCredits;
                return (
                  <div className="space-y-1">
                    <p className={cn("text-xs", charCount > 120 ? "text-destructive" : "text-muted-foreground")}>
                      {charCount} characters · {segments} segment{segments > 1 ? "s" : ""} · {recipientCount} recipient{recipientCount > 1 ? "s" : ""} · <strong>{totalCredits} credit{totalCredits > 1 ? "s" : ""}</strong>
                      {walletBalance !== null && <span className="ml-1">(balance: {walletBalance})</span>}
                    </p>
                    {walletBalance !== null && !hasEnough && (
                      <Alert className="border-destructive/50 bg-destructive/5 py-2">
                        <AlertTriangle className="h-3 w-3 text-destructive" />
                        <AlertDescription className="text-xs flex items-center justify-between">
                          <span>Insufficient credits. Need {totalCredits}, have {walletBalance}.</span>
                          <Button size="sm" variant="outline" className="ml-2 h-6 text-xs" onClick={() => navigate("/wallet")}>Top Up</Button>
                        </AlertDescription>
                      </Alert>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Delivery Channel */}
            <div className="space-y-2">
              <Label>Delivery Channel</Label>
              <div className="flex gap-2">
                {channelOptions.map((opt) => {
                  const locked = !canUseChannel(opt.value);
                  const selected = channel === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleChannelSelect(opt.value)}
                      className={cn(
                        "flex items-center gap-2 rounded-md border px-4 py-2.5 text-sm font-medium transition-colors",
                        selected && !locked
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input bg-background text-foreground hover:bg-accent",
                        locked && "opacity-60 cursor-pointer"
                      )}
                    >
                      {opt.icon}
                      {opt.label}
                      {locked && <Lock className="h-3 w-3 ml-1 text-muted-foreground" />}
                    </button>
                  );
                })}
              </div>
              {isGuest && (
                <p className="text-xs text-muted-foreground">SMS & WhatsApp require an account. <button type="button" className="text-primary hover:underline" onClick={() => setGateModal({ open: true, variant: "guest" })}>Sign up</button></p>
              )}
              {!isGuest && !isPremium && (
                <p className="text-xs text-muted-foreground">SMS & WhatsApp available on Premium plan. <button type="button" className="text-primary hover:underline" onClick={() => navigate("/upgrade")}>Upgrade</button></p>
              )}
            </div>

            {/* Phone number (only for sms/whatsapp) */}
            {(channel === "sms" || channel === "whatsapp") && (
              <div className="space-y-2">
                <Label htmlFor="phone">Phone Number *</Label>
                <Input
                  id="phone"
                  type="tel"
                  placeholder="0241234567"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                />
              </div>
            )}

            {/* Recipients */}
            <div className="space-y-2">
              <Label>Recipients * {limits.maxRecipients !== Infinity && <span className="text-muted-foreground font-normal">(max {limits.maxRecipients})</span>}</Label>
              <EmailTagInput
                emails={emails}
                onChange={setEmails}
                placeholder="recipient@example.com"
                maxRecipients={limits.maxRecipients}
              />
            </div>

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
                <div>
                  <p className="text-sm text-muted-foreground py-2 px-3 border rounded-md bg-muted/50">
                    Recurring reminders require {isGuest ? "an account" : "a Premium plan"}.{" "}
                    <button type="button" className="text-primary hover:underline" onClick={() => navigate(isGuest ? "/auth" : "/upgrade")}>
                      {isGuest ? "Sign up" : "Upgrade"}
                    </button>
                  </p>
                </div>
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
                {loading ? "Scheduling..." : "Schedule Reminder"}
              </Button>
              <Button variant="outline" onClick={handleTestEmail}>
                Test Email
              </Button>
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
