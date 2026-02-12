import { Mail } from "lucide-react";

export default function EmailSettings() {
  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Mail className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Email Settings</h1>
      </div>
      <p className="text-muted-foreground">Resend provider config, FROM_EMAIL, test email, rate limits — coming in Phase 2.</p>
    </div>
  );
}
