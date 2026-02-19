import { useImpersonation } from "@/lib/impersonation";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { adminAction } from "@/lib/useAdminAction";
import { Shield, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ImpersonationBanner() {
  const { active, targetEmail, targetUserId, adminSessionBackup, endImpersonation } = useImpersonation();
  const navigate = useNavigate();

  if (!active) return null;

  const handleExit = async () => {
    try {
      // Restore admin session
      if (adminSessionBackup) {
        const backup = JSON.parse(adminSessionBackup);
        await supabase.auth.setSession({
          access_token: backup.access_token,
          refresh_token: backup.refresh_token,
        });
      }
      // Log impersonation end (best effort, may fail if session switched)
      try {
        await adminAction("end_impersonation", { impersonated_user_id: targetUserId });
      } catch {}
    } catch {
      // If session restore fails, sign out
      await supabase.auth.signOut();
    }
    endImpersonation();
    navigate("/admin/users");
  };

  return (
    <div className="fixed top-0 left-0 right-0 z-[100] bg-destructive text-destructive-foreground px-4 py-2 flex items-center justify-between text-sm">
      <div className="flex items-center gap-2">
        <Shield className="h-4 w-4" />
        <span>Viewing as: <strong>{targetEmail}</strong></span>
      </div>
      <Button variant="ghost" size="sm" className="text-destructive-foreground hover:bg-destructive/80 h-7" onClick={handleExit}>
        <X className="h-3 w-3 mr-1" /> Exit Impersonation
      </Button>
    </div>
  );
}
