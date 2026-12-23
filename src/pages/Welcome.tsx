import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { checkFeatureEntitlement, type FeatureEntitlement } from "@/lib/entitlements";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, Bell, Bot, Crown, Sparkles, Target } from "lucide-react";

type PathChoice = "reminders" | "goals" | "both";
type FirstStep = "reminder" | "goal";
const GOAL_KEY = "remgh_onboarding_goal_draft";

export default function Welcome({ onComplete }: { onComplete: () => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [path, setPath] = useState<PathChoice | null>(() => {
    const saved = localStorage.getItem("remgh_onboarding_path");
    return saved === "reminders" || saved === "goals" || saved === "both" ? saved : null;
  });
  const [firstStep, setFirstStep] = useState<FirstStep>(() => localStorage.getItem("remgh_onboarding_path") === "goals" || localStorage.getItem("remgh_onboarding_first_step") === "goal" ? "goal" : "reminder");
  const [goal, setGoal] = useState(() => localStorage.getItem(GOAL_KEY) || "");
  const [access, setAccess] = useState<FeatureEntitlement | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user || (path !== "goals" && path !== "both")) return;
    let active = true;
    setChecking(true);
    checkFeatureEntitlement("ai.goal_planning").then(v => { if (active) setAccess(v); })
      .catch(() => { if (active) setAccess(null); })
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [path, user?.id]);

  function choose(value: PathChoice) {
    setPath(value);
    setFirstStep(value === "goals" ? "goal" : "reminder");
    localStorage.setItem("remgh_onboarding_first_step", value === "goals" ? "goal" : "reminder");
    localStorage.setItem("remgh_onboarding_path", value);
  }

  async function proceed() {
    setError("");
    if (!path) { setError("Choose how you would like RemGH to help."); return; }
    if (firstStep === "goal" && !goal.trim()) { setError("Tell your AI companion what you want to achieve."); return; }
    if (firstStep === "goal") localStorage.setItem(GOAL_KEY, goal.trim());
    else localStorage.setItem("reminder_draft", JSON.stringify({
      title: "My first RemGH reminder", message: "", emailRecipients: user?.email ? [user.email] : [],
      smsRecipients: [], time: "09:00", timezone: "Africa/Accra", repeatType: "none",
      priority: "normal", channelEmail: true, channelSms: false,
    }));
    if (firstStep === "goal" && !user) { navigate("/auth"); return; }

    setSaving(true);
    if (user) {
      const { error: saveError } = await supabase.from("profiles").update({
        onboarding_path: path, onboarding_completed_at: new Date().toISOString(),
      }).eq("id", user.id);
      if (saveError) { setSaving(false); setError("Could not save your onboarding progress. Please try again."); return; }
    } else localStorage.setItem("remgh_onboarding_completed_v1", "true");
    setSaving(false);
    onComplete();
    if (firstStep === "goal") navigate("/goals", { state: { onboarding: true } });
  }

  const limit = access?.max_goal_duration_days ?? (access?.tier === "free" ? 3 : null);
  const planText = access?.tier === "free"
    ? limit != null ? `Your Free plan allows goals up to ${limit} day(s). Premium offers longer goal timelines and expanded AI planning, subject to the current plan settings.`
      : "Your Free plan has configured AI Goal Planning limits. You can review Premium options at any time."
    : "Your Premium access follows the goal-planning allowance configured for your account.";

  return <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 px-4 py-10 text-white">
    <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
    <div className="pointer-events-none absolute -bottom-24 -right-20 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl" />
    <div className="relative w-full max-w-xl space-y-6">
      <div className="flex items-center justify-center gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10"><Bell className="h-6 w-6 text-cyan-300" /></div><span className="text-2xl font-bold">RemGH</span></div>
      <div className="text-center"><Badge className="border-white/15 bg-white/10 text-cyan-200">Your personal AI companion</Badge><h1 className="mt-4 text-3xl font-bold sm:text-4xl">A little help to stay on track.</h1><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-300">I can help you remember what matters, turn ambitions into practical steps, and keep you moving forward.</p></div>
      <Card className="border-white/10 bg-white text-slate-900 shadow-2xl"><CardContent className="space-y-5 p-5 sm:p-7">
        <div className="flex items-start gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700"><Bot className="h-5 w-5" /></div><div className="rounded-2xl rounded-tl-sm bg-slate-100 px-4 py-3 text-sm">Hi{user?.user_metadata?.full_name ? `, ${user.user_metadata.full_name.split(" ")[0]}` : ""}! What would you like us to work on together?</div></div>
        <div className="grid gap-3 sm:grid-cols-3">
          {([["reminders","Reminders","Remember tasks and important moments.",Bell],["goals","Achieve goals","Turn a goal into a practical plan.",Target],["both","Both","Everyday reminders and bigger plans.",Sparkles]] as const).map(([value,label,desc,Icon]) => <button key={value} type="button" onClick={() => choose(value)} className={`rounded-xl border p-4 text-left transition hover:border-indigo-400 hover:bg-indigo-50 ${path === value ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-100" : "border-slate-200"}`}><Icon className="mb-3 h-5 w-5 text-indigo-600" /><span className="block text-sm font-semibold">{label}</span><span className="mt-1 block text-xs text-slate-500">{desc}</span></button>)}
        </div>
        {path && <div className="space-y-4 border-t pt-5">
          {path === "both" && <div className="space-y-2"><p className="text-sm font-medium">What should we set up first?</p><div className="grid grid-cols-2 gap-2"><Button type="button" variant={firstStep === "reminder" ? "default" : "outline"} onClick={() => { setFirstStep("reminder"); localStorage.setItem("remgh_onboarding_first_step", "reminder"); }}><Bell className="mr-2 h-4 w-4" />Reminder</Button><Button type="button" variant={firstStep === "goal" ? "default" : "outline"} onClick={() => { setFirstStep("goal"); localStorage.setItem("remgh_onboarding_first_step", "goal"); }}><Target className="mr-2 h-4 w-4" />Goal</Button></div></div>}
          {path === "both" && firstStep === "reminder" && <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-sm text-slate-700">{user ? checking ? "Checking your Goal Planning access…" : access?.tier === "free" ? `Goal Planning is included on Free with up to ${access.max_goal_duration_days ?? 3} days per goal. Premium offers longer goal timelines and expanded AI planning.` : "Goal Planning is included in your RemGH toolkit. Premium access follows your configured plan limits." : "You can set up Goal Planning after signing in. Free access has a shorter goal duration limit; Premium offers expanded AI planning."} {user && access?.tier === "free" && <button type="button" className="ml-1 font-semibold text-indigo-700 underline" onClick={() => navigate("/upgrade")}>View Premium</button>}</div>}
          {firstStep === "goal" ? <div className="space-y-3"><div className="space-y-2"><label htmlFor="welcome-goal" className="text-sm font-medium">What is one thing you would like to achieve?</label><Textarea id="welcome-goal" rows={3} value={goal} onChange={e => { setGoal(e.target.value); localStorage.setItem(GOAL_KEY,e.target.value); }} placeholder="e.g. Grow my business, learn a skill, or prepare for a career change" /></div>
            {user ? <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-sm text-slate-700"><div className="mb-1 flex items-center gap-2 font-semibold"><Crown className="h-4 w-4 text-amber-600" />Your Goal Planning access</div>{checking ? "Checking your current plan…" : access ? <>{planText} {access.tier === "free" && <button type="button" className="ml-1 font-semibold text-indigo-700 underline" onClick={() => navigate("/upgrade")}>View Premium</button>}</> : "Your access will be checked when you open Goal Planning. You can review Premium options at any time."}</div> : <p className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600">Sign in or create a free account to save your goal and check the available planning limits.</p>}
          </div> : <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-600">We'll prepare your first reminder. You can choose its date, time and delivery method next.</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button className="w-full" onClick={firstStep === "goal" && user && access && !access.allowed ? () => navigate("/upgrade") : proceed} disabled={saving || checking}>{saving ? "Getting things ready…" : firstStep === "goal" && !user ? "Continue to sign in" : firstStep === "goal" && access && !access.allowed ? "View Premium options" : firstStep === "goal" ? "Start my first goal" : "Create my first reminder"}{!saving && <ArrowRight className="ml-2 h-4 w-4" />}</Button>
          {firstStep === "goal" && user && access?.tier === "free" && <p className="text-center text-xs text-slate-500">You can start with Free access. Upgrading is optional.</p>}
        </div>}
      </CardContent></Card>
      <p className="text-center text-xs text-slate-400">Simple reminders. Clear goals. Steady progress.</p>
    </div>
  </main>;
}