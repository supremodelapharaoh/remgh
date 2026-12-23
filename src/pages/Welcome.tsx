import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useBranding } from "@/lib/branding";
import { checkFeatureEntitlement, type FeatureEntitlement } from "@/lib/entitlements";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, Bell, Bot, Crown, Sparkles, Target, Check } from "lucide-react";

type PathChoice = "reminders" | "goals" | "both";
type FirstStep = "reminder" | "goal";
const GOAL_KEY = "remgh_onboarding_goal_draft";

export default function Welcome({ onComplete }: { onComplete: () => void }) {
  const { user } = useAuth();
  const { branding } = useBranding();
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
    let active = true; setChecking(true);
    checkFeatureEntitlement("ai.goal_planning").then(v => { if (active) setAccess(v); })
      .catch(() => { if (active) setAccess(null); }).finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [path, user?.id]);
  function choose(value: PathChoice) {
    setPath(value); setFirstStep(value === "goals" ? "goal" : "reminder");
    localStorage.setItem("remgh_onboarding_first_step", value === "goals" ? "goal" : "reminder");
    localStorage.setItem("remgh_onboarding_path", value);
  }
  async function proceed() {
    setError("");
    if (!path) { setError("Choose how you would like RemGH to help."); return; }
    if (firstStep === "goal" && !goal.trim()) { setError("Tell your AI companion what you want to achieve."); return; }
    if (firstStep === "goal") localStorage.setItem(GOAL_KEY, goal.trim());
    else localStorage.setItem("reminder_draft", JSON.stringify({ title: "My first RemGH reminder", message: "", emailRecipients: user?.email ? [user.email] : [], smsRecipients: [], time: "09:00", timezone: "Africa/Accra", repeatType: "none", priority: "normal", channelEmail: true, channelSms: false }));
    if (firstStep === "goal" && !user) { navigate("/auth"); return; }
    setSaving(true);
    if (user) {
      const { error: saveError } = await supabase.from("profiles").update({ onboarding_path: path, onboarding_completed_at: new Date().toISOString() }).eq("id", user.id);
      if (saveError) { setSaving(false); setError("Could not save your onboarding progress. Please try again."); return; }
    } else localStorage.setItem("remgh_onboarding_completed_v1", "true");
    setSaving(false); onComplete();
    if (firstStep === "goal") navigate("/goals", { state: { onboarding: true } });
  }
  const limit = access?.max_goal_duration_days ?? (access?.tier === "free" ? 3 : null);
  const planText = access?.tier === "free"
    ? limit != null ? `Your Free plan allows goals up to ${limit} day(s). Premium offers longer goal timelines and expanded AI planning, subject to current plan settings.` : "Your Free plan has configured AI Goal Planning limits. Review Premium options at any time."
    : "Your Premium access follows the goal-planning allowance configured for your account.";
  const choices = [
    { value: "reminders" as const, label: "Stay organised", desc: "Remember tasks, dates and the little things.", Icon: Bell, number: "01" },
    { value: "goals" as const, label: "Make progress", desc: "Turn an ambition into a practical roadmap.", Icon: Target, number: "02" },
    { value: "both" as const, label: "Do both", desc: "Bring everyday plans and bigger goals together.", Icon: Sparkles, number: "03" },
  ];
  return <main className="relative min-h-screen overflow-hidden px-4 py-8 text-foreground sm:px-8 sm:py-12">
    <div className="pointer-events-none absolute -right-32 -top-32 h-[32rem] w-[32rem] rounded-full bg-primary/20 blur-[110px]"/>
    <div className="pointer-events-none absolute -bottom-48 -left-28 h-[34rem] w-[34rem] rounded-full bg-accent/20 blur-[120px]"/>
    <div className="relative mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl items-center gap-10 lg:grid-cols-[0.95fr_1.05fr]">
      <section className="space-y-8">
        <div className="flex items-center gap-3">
          {branding.logo_url ? <img src={branding.logo_url} alt="" className="h-12 w-12 rounded-2xl object-contain"/> : <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground"><Bell className="h-6 w-6"/></div>}
          <div><div className="text-xl font-extrabold tracking-tight">{branding.app_name}</div><div className="text-xs text-muted-foreground">YOUR PERSONAL PLANNING SPACE</div></div>
        </div>
        <div className="space-y-5">
          <Badge className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-primary hover:bg-primary/10">A clearer day starts here</Badge>
          <h1 className="app-display max-w-xl">Make time for your <span className="text-primary">highlight.</span></h1>
          <p className="max-w-lg text-base leading-7 text-muted-foreground sm:text-lg">A little help to remember what matters, focus on what moves you forward, and make steady progress—one day at a time.</p>
          <div className="flex flex-wrap gap-3 text-xs font-medium text-muted-foreground"><span className="flex items-center gap-2"><Check className="h-4 w-4 text-primary"/>Clear priorities</span><span className="flex items-center gap-2"><Check className="h-4 w-4 text-primary"/>Practical next steps</span><span className="flex items-center gap-2"><Check className="h-4 w-4 text-primary"/>Your pace, your plan</span></div>
        </div>
        <div className="hidden items-center gap-3 border-l-2 border-primary/70 pl-4 lg:flex"><Bot className="h-6 w-6 text-primary"/><p className="max-w-sm text-sm text-muted-foreground">Your AI companion helps shape the plan. You stay in control of every decision.</p></div>
      </section>
      <Card className="app-panel rounded-[1.75rem] border-white/10">
        <CardContent className="space-y-6 p-5 sm:p-8">
          <div className="flex items-start gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground"><Bot className="h-6 w-6"/></div><div><div className="font-semibold">Hello{user?.user_metadata?.full_name ? `, ${user.user_metadata.full_name.split(" ")[0]}` : " there"}.</div><p className="mt-1 text-sm text-muted-foreground">What would you like a hand with?</p></div></div>
          <div className="grid gap-3">
            {choices.map(({value,label,desc,Icon,number})=><button key={value} type="button" onClick={()=>choose(value)} className={`group flex items-center gap-4 rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/60 hover:bg-primary/5 ${path===value?"border-primary bg-primary/10 shadow-[0_0_0_1px_hsl(var(--primary)/.3)]":"border-border bg-background/30"}`}>
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${path===value?"bg-primary text-primary-foreground":"bg-secondary text-primary"}`}><Icon className="h-5 w-5"/></span>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{label}</span><span className="mt-1 block text-sm text-muted-foreground">{desc}</span></span>
              <span className="text-xs font-bold tracking-widest text-primary">{number}</span>
            </button>)}
          </div>
          {path && <div className="space-y-4 border-t border-border pt-5">
            {path==="both"&&<div className="space-y-2"><p className="text-sm font-medium">Which would you like to begin with?</p><div className="grid grid-cols-2 gap-2"><Button type="button" variant={firstStep==="reminder"?"default":"outline"} onClick={()=>{setFirstStep("reminder");localStorage.setItem("remgh_onboarding_first_step","reminder");}}><Bell className="mr-2 h-4 w-4"/>Reminder</Button><Button type="button" variant={firstStep==="goal"?"default":"outline"} onClick={()=>{setFirstStep("goal");localStorage.setItem("remgh_onboarding_first_step","goal");}}><Target className="mr-2 h-4 w-4"/>Goal</Button></div></div>}
            {firstStep==="goal"?<div className="space-y-3"><div className="space-y-2"><label htmlFor="welcome-goal" className="text-sm font-medium">What is one thing you would like to achieve?</label><Textarea id="welcome-goal" rows={3} value={goal} onChange={e=>{setGoal(e.target.value);localStorage.setItem(GOAL_KEY,e.target.value);}} placeholder="e.g. Grow my business, learn a skill, or prepare for a career change" className="rounded-xl bg-background/60"/></div>
              {user?<div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm"><div className="mb-1 flex items-center gap-2 font-semibold"><Crown className="h-4 w-4 text-primary"/>Your plan access</div>{checking?"Checking your current plan…":access?<>{planText} {access.tier==="free"&&<button type="button" className="ml-1 font-semibold text-primary underline" onClick={()=>navigate("/upgrade")}>View Premium</button>}</>:"Your access will be checked when you open Goal Planning. You can review Premium options at any time."}</div>:<p className="rounded-xl bg-secondary p-3 text-xs text-muted-foreground">Sign in or create a free account to save your goal and check the available planning limits.</p>}
            </div>:<div className="rounded-xl bg-secondary/70 p-3 text-sm text-muted-foreground">We'll prepare your first reminder. You can choose its date, time and delivery method next.</div>}
            {path==="both"&&firstStep==="reminder"&&<p className="text-xs text-muted-foreground">Goal Planning has Free and Premium access levels. Your available limits will be shown when you open it.</p>}
            {error&&<p className="text-sm text-destructive">{error}</p>}
            <Button className="h-12 w-full rounded-xl text-sm font-bold" onClick={firstStep==="goal"&&user&&access&&!access.allowed?()=>navigate("/upgrade"):proceed} disabled={saving||checking}>{saving?"Getting things ready…":firstStep==="goal"&&!user?"Continue to sign in":firstStep==="goal"&&access&&!access.allowed?"View Premium options":firstStep==="goal"?"Start my first goal":"Create my first reminder"}{!saving&&<ArrowRight className="ml-2 h-4 w-4"/>}</Button>
            {firstStep==="goal"&&user&&access?.tier==="free"&&<p className="text-center text-xs text-muted-foreground">You can start with Free access. Upgrading is optional.</p>}
          </div>}
          <p className="text-center text-xs text-muted-foreground">{branding.tagline}</p>
        </CardContent>
      </Card>
    </div>
  </main>;
}
