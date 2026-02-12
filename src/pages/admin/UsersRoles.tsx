import { Users } from "lucide-react";

export default function UsersRoles() {
  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Users className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Users & Roles</h1>
      </div>
      <p className="text-muted-foreground">Invite users, manage roles (admin/editor/viewer), enable/disable — coming in Phase 2.</p>
    </div>
  );
}
