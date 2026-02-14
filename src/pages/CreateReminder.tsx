import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { getGuestId } from "@/lib/guest";
import Turnstile from "@/components/Turnstile";
import EmailTagInput from "@/components/EmailTagInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { CalendarIcon, Clock, Bell, Send } from "lucide-react";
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

export default function CreateReminder() {
  const { user } = useAuth();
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
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaSiteKey, setCaptchaSiteKey] = useState("");

  const isGuest = !user;

  useEffect(() => {
    if (!isGuest) return;
    supabase.functions.invoke("get-captcha-config").then(({ data }) => {
      if (data?.siteKey) setCaptchaSiteKey(data.siteKey);
    });
  }, [isGuest]);

  useEffect(() => {
    if (user?.email && emails.length === 0) setEmails([user.email]);
  }, [user]);

  const handleSchedule = async () => {
    if (!title || emails.length === 0 || !date || !time) {
      toast({ title: "Missing fields", description: "Please fill in all required fields.", variant: "destructive" });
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

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-lg px-4 py-8">
        <Card className="shadow-lg">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-primary" />
              <CardTitle>Create Reminder</CardTitle>
            </div>
            <CardDescription>We'll send an email at the scheduled time.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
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

            {/* Recipients */}
            <div className="space-y-2">
              <Label>Recipients *</Label>
              <EmailTagInput emails={emails} onChange={setEmails} placeholder="recipient@example.com" />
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
              <Label>Repeat</Label>
              <Select value={repeatType} onValueChange={setRepeatType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                </SelectContent>
              </Select>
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
    </div>
  );
}
