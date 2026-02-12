import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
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
import { CalendarIcon, Clock, Bell, Send, List } from "lucide-react";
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
  const [email, setEmail] = useState(user?.email ?? "");
  const [date, setDate] = useState<Date>();
  const [time, setTime] = useState("09:00");
  const [timezone, setTimezone] = useState("Africa/Accra");
  const [repeatType, setRepeatType] = useState("none");
  const [priority, setPriority] = useState("normal");
  const [loading, setLoading] = useState(false);

  const handleSchedule = async () => {
    if (!title || !email || !date || !time) {
      toast({ title: "Missing fields", description: "Please fill in all required fields.", variant: "destructive" });
      return;
    }

    setLoading(true);
    const [hours, minutes] = time.split(":").map(Number);
    const scheduledDate = new Date(date);
    scheduledDate.setHours(hours, minutes, 0, 0);

    const { error } = await supabase.from("reminders").insert({
      user_id: user?.id ?? null,
      title,
      message,
      email,
      scheduled_datetime: scheduledDate.toISOString(),
      timezone,
      repeat_type: repeatType,
      priority,
    } as any);

    setLoading(false);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      navigate("/success", { state: { title, scheduledDate: scheduledDate.toISOString() } });
    }
  };

  const handleTestEmail = async () => {
    if (!email) {
      toast({ title: "Missing email", description: "Please enter an email address.", variant: "destructive" });
      return;
    }
    try {
      const res = await supabase.functions.invoke("send-test-email", {
        body: { email, title, message },
      });
      if (res.error) throw res.error;
      if (res.data?.error) {
        toast({ title: "Email failed", description: res.data.error, variant: "destructive" });
        return;
      }
      toast({ title: "Test sent!", description: "Check your inbox." });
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

            {/* Email */}
            <div className="space-y-2">
              <Label htmlFor="email">Send to Email *</Label>
              <Input id="email" type="email" placeholder="recipient@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>

            {/* Date & Time */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Date *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !date && "text-muted-foreground")}>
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
                  <Clock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input id="time" type="time" className="pl-9" value={time} onChange={(e) => setTime(e.target.value)} />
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
