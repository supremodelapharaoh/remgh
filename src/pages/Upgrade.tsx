import AppHeader from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Sparkles, Mail, MessageSquare, Phone } from "lucide-react";

export default function Upgrade() {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-2xl px-4 py-12">
        <div className="text-center mb-8">
          <Sparkles className="h-10 w-10 text-primary mx-auto mb-3" />
          <h1 className="text-3xl font-bold tracking-tight">Upgrade Your Plan</h1>
          <p className="text-muted-foreground mt-2">Unlock SMS and WhatsApp reminders with our paid plan.</p>
        </div>

        <div className="grid sm:grid-cols-2 gap-6">
          {/* Free */}
          <Card>
            <CardHeader>
              <CardTitle>Free</CardTitle>
              <CardDescription>Email reminders</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-2 text-sm">
                <Mail className="h-4 w-4 text-primary" /> Email delivery
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <MessageSquare className="h-4 w-4" /> WhatsApp — locked
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Phone className="h-4 w-4" /> SMS — locked
              </div>
              <p className="text-2xl font-bold pt-2">$0<span className="text-sm font-normal text-muted-foreground">/mo</span></p>
              <Button variant="outline" className="w-full" disabled>Current plan</Button>
            </CardContent>
          </Card>

          {/* Paid */}
          <Card className="border-primary">
            <CardHeader>
              <CardTitle>Pro</CardTitle>
              <CardDescription>All channels unlocked</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-2 text-sm">
                <Mail className="h-4 w-4 text-primary" /> Email delivery
              </div>
              <div className="flex items-center gap-2 text-sm">
                <MessageSquare className="h-4 w-4 text-primary" /> WhatsApp delivery
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Phone className="h-4 w-4 text-primary" /> SMS delivery
              </div>
              <p className="text-2xl font-bold pt-2">Coming soon</p>
              <Button className="w-full" disabled>Coming soon</Button>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
