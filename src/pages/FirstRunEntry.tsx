import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import CreateReminder from "@/pages/CreateReminder";
import Welcome from "@/pages/Welcome";

export default function FirstRunEntry() {
  const { user, loading } = useAuth();
  const [checking, setChecking] = useState(true);
  const [welcome, setWelcome] = useState(false);
  useEffect(() => {
    let active = true;
    async function check() {
      if (loading) return;
      if (!user) {
        if (active) { setWelcome(localStorage.getItem("remgh_onboarding_completed_v1") !== "true" && localStorage.getItem("remgh_onboarding_deferred_v1") !== "true"); setChecking(false); }
        return;
      }
      const { data, error } = await supabase.from("profiles").select("onboarding_completed_at").eq("id", user.id).maybeSingle();
      if (active) { setWelcome(localStorage.getItem("remgh_onboarding_deferred_v1") !== "true" && (!!error || !data?.onboarding_completed_at || !!localStorage.getItem("remgh_onboarding_goal_draft"))); setChecking(false); }
    }
    void check();
    return () => { active = false; };
  }, [user?.id, loading]);
  if (checking || loading) return <div className="flex min-h-screen items-center justify-center bg-slate-950"><div className="h-9 w-9 animate-spin rounded-full border-4 border-white/20 border-t-white" /></div>;
  if (welcome) return <Welcome onComplete={() => setWelcome(false)} />;
  return <CreateReminder />;
}