import { Bell } from "lucide-react";

export default function AdminReminders() {
  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Bell className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Reminders</h1>
      </div>
      <p className="text-muted-foreground">Admin view of all reminders with filters, actions, and bulk actions — coming in Phase 2.</p>
    </div>
  );
}
