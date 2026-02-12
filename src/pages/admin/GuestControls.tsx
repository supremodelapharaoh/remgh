import { Shield } from "lucide-react";

export default function GuestControls() {
  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Shield className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Guest Controls</h1>
      </div>
      <p className="text-muted-foreground">Set daily limit value, toggle captcha on/off — coming in Phase 2.</p>
    </div>
  );
}
