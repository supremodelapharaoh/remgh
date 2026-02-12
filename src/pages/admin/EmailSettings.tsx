import { useState } from "react";
import { Mail, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

export default function EmailSettings() {
  const { toast } = useToast();
  const [testEmail, setTestEmail] = useState("");
  const [sending, setSending] = useState(false);

  const handleTestEmail = async () => {
    if (!testEmail) {
      toast({ title: "Enter an email", variant: "destructive" });
      return;
    }
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-test-email", {
        body: { email: testEmail, title: "Admin Test", message: "This is a test email sent from the admin panel." },
      });
      if (error) throw error;
      if (data?.error) {
        toast({ title: "Failed", description: data.error, variant: "destructive" });
      } else {
        toast({ title: "Test email sent!", description: `Check ${testEmail}` });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setSending(false);
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-6">
        <Mail className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Email Settings</h1>
      </div>

      <div className="grid gap-6 max-w-xl">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Email Provider</CardTitle>
            <CardDescription>Emails are sent via Resend. The API key and sender address are configured as backend secrets.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-[hsl(var(--success))]" />
              <span className="text-sm text-muted-foreground">RESEND_API_KEY — configured</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-[hsl(var(--success))]" />
              <span className="text-sm text-muted-foreground">FROM_EMAIL — configured</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Send Test Email</CardTitle>
            <CardDescription>Verify your email delivery is working.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="test-email">Recipient</Label>
              <Input id="test-email" type="email" placeholder="you@example.com" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} />
            </div>
            <Button onClick={handleTestEmail} disabled={sending}>
              <Send className="mr-2 h-4 w-4" />
              {sending ? "Sending..." : "Send Test"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
