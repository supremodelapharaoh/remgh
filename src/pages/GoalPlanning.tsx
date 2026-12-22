import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { requestRemGhAi } from "@/lib/ai-gateway";
import { checkFeatureEntitlement, type FeatureEntitlement } from "@/lib/entitlements";
import AppHeader from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Sparkles, Target, CalendarDays, ArrowLeft } from "lucide-react";

type GoalPlan = {
  id: string; title: string; category: string; goal_statement: string; duration_days: number;
  status: string; assessment: any; roadmap: any; created_at: string;
};

const categories = [
  { value: "career", label: "Career & Professional Growth" },
  { value: "business", label: "Business & Entrepreneurship" },
  { value: "education", label: "Education & Learning" },
  { value: "health", label: "Health & Fitness" },
  { value: "financial", label: "Personal Finance" },
  { value: "personal", label: "Personal Development" },
  { value: "relationships", label: "Relationships & Family" },
  { value: "spiritual", label: "Spiritual & Faith" },
  { value: "other", label: "Other" },
];

function parseJson(text: string) {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  return JSON.parse(cleaned);
}

export default function GoalPlanning() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [goal, setGoal] = useState("");
  const [category, setCategory] = useState("personal");
  const [duration, setDuration] = useState("3");
  const [targetDate, setTargetDate] = useState("");
  const [strengths, setStrengths] = useState("");
  const [skills, setSkills] = useState("");
  const [experience, setExperience] = useState("");
  const [interests, setInterests] = useState("");
  const [constraints, setConstraints] = useState("");
  const [hours, setHours] = useState("5");
  const [location, setLocation] = useState("");
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [profileSaved, setProfileSaved] = useState(false);
  const [goalAccess, setGoalAccess] = useState<FeatureEntitlement | null>(null);
  const maxGoalDuration = goalAccess?.max_goal_duration_days ?? (goalAccess?.tier === "premium" ? 3650 : 3);
  const hasConfiguredGoalDurationCap = goalAccess?.max_goal_duration_days != null;

  async function load() {
    if (!user) return;
    const [{ data: profile }, { data: savedPlans }, entitlement] = await Promise.all([
      supabase.from("goal_planning_profiles").select("*").eq("user_id", user.id).maybeSingle(),
      supabase.from("goal_plans").select("*").order("updated_at", { ascending: false }),
      checkFeatureEntitlement("ai.goal_planning"),
    ]);
    setGoalAccess(entitlement);
    const configuredMax = entitlement.max_goal_duration_days ?? 3;
    setDuration((current) => String(Math.min(Math.max(1, Number(current) || 3), configuredMax)));
    if (profile) {
      setStrengths((profile.strengths ?? []).join(", "));
      setSkills((profile.skills ?? []).join(", "));
      setExperience(profile.experience ?? "");
      setInterests((profile.interests ?? []).join(", "));
      setConstraints(profile.constraints ?? "");
      setHours(profile.preferred_hours_per_week?.toString() ?? "5");
      setLocation(profile.location ?? "");
      setProfileSaved(true);
    }
    setPlans((savedPlans ?? []) as GoalPlan[]);
    setFetching(false);
  }

  useEffect(() => { void load(); }, [user?.id]);

  const split = (value: string) => value.split(",").map((v) => v.trim()).filter(Boolean);

  async function generatePlan() {
    if (!user || !goal.trim()) return;
    const requestedDuration = Number(duration);
    if (!goalAccess?.allowed) {
      toast({
        title: "Goal Planning is unavailable",
        description: goalAccess?.upgrade_message || "This feature is not currently enabled for your account.",
        variant: "destructive",
      });
      return;
    }
    if (!Number.isInteger(requestedDuration) || requestedDuration < 1 || requestedDuration > maxGoalDuration) {
      toast({
        title: "Goal duration exceeds your plan",
        description: `Your current plan allows a maximum of ${maxGoalDuration} day(s) per goal.`,
        variant: "destructive",
      });
      return;
    }
    setLoading(true);
    try {
      // Recheck immediately before generation; database trigger also enforces this
      // when the roadmap is saved, so a browser-side change cannot bypass the cap.
      const latestEntitlement = await checkFeatureEntitlement("ai.goal_planning");
      if (!latestEntitlement.allowed) throw new Error(latestEntitlement.upgrade_message || "Goal Planning is not enabled for your account.");
      const latestMax = latestEntitlement.max_goal_duration_days ?? (latestEntitlement.tier === "premium" ? 3650 : 3);
      if (requestedDuration > latestMax) throw new Error(`Your plan allows a maximum goal duration of ${latestMax} day(s).`);
      const profile = {
        strengths: split(strengths), skills: split(skills), experience, interests: split(interests),
        constraints, preferred_hours_per_week: Number(hours), location,
      };
      const { error: profileError } = await supabase.from("goal_planning_profiles").upsert({
        user_id: user.id, ...profile, profile_completed_at: new Date().toISOString(),
      });
      if (profileError) throw profileError;
      setProfileSaved(true);

      const response = await requestRemGhAi("goal_planning", {
        task: "Create a realistic goal assessment and strategic roadmap. Return ONLY valid JSON matching the requested schema.",
        goal: { statement: goal.trim(), category, duration_days: requestedDuration, target_date: targetDate || null },
        user_profile: profile,
        planning_rules: [
          "Be specific to the user's stated goal, strengths, experience, skills, interests, constraints and available weekly hours.",
          "Identify current advantages, capability gaps, feasibility, risks and practical ways to close gaps.",
          "Return a strategic roadmap with milestones for the full goal duration.",
          "Return a detailed activity batch for only the first 14 days. Further batches will be planned progressively.",
          "Each activity must include title, description, day_offset (integer from 0 to 13), duration_minutes and milestone_index (zero-based or null).",
          "Do not create, schedule or claim to have created reminders. The user must review and approve a plan first.",
          "Do not invent qualifications, contacts, opportunities, costs or facts. State assumptions and uncertainties.",
        ],
        output_schema: {
          title: "string",
          feasibility: "low | medium | high",
          feasibility_explanation: "string",
          advantages: ["string"],
          gaps: ["string"],
          risks: ["string"],
          assumptions: ["string"],
          milestones: [{ title: "string", description: "string", day_offset: "integer" }],
          activities: [{ title: "string", description: "string", day_offset: "integer 0-13", duration_minutes: "integer", milestone_index: "integer|null" }],
          next_review_in_days: "integer",
        },
      });
      const plan = parseJson(response.content);
      if (!Array.isArray(plan.milestones) || !Array.isArray(plan.activities)) {
        throw new Error("The AI returned an incomplete roadmap. Please try again.");
      }
      const { data: saved, error: saveError } = await supabase.from("goal_plans").insert({
        user_id: user.id, title: String(plan.title || goal).slice(0, 180), category,
        goal_statement: goal.trim(), target_date: targetDate || null, duration_days: requestedDuration,
        assessment: {
          feasibility: plan.feasibility, feasibility_explanation: plan.feasibility_explanation,
          advantages: plan.advantages ?? [], gaps: plan.gaps ?? [], risks: plan.risks ?? [],
          assumptions: plan.assumptions ?? [],
        },
        roadmap: { milestones: plan.milestones, next_review_in_days: plan.next_review_in_days ?? 14 },
      }).select("*").single();
      if (saveError) throw saveError;

      const milestoneRows = plan.milestones.map((m: any, index: number) => ({
        plan_id: saved.id, user_id: user.id, title: String(m.title || `Milestone ${index + 1}`),
        description: String(m.description || ""), sequence: index,
        target_date: m.day_offset != null ? new Date(Date.now() + Number(m.day_offset) * 86400000).toISOString().slice(0, 10) : null,
      }));
      const { data: milestones, error: milestoneError } = await supabase.from("goal_milestones").insert(milestoneRows).select("id");
      if (milestoneError) throw milestoneError;

      const activityRows = plan.activities.map((a: any, index: number) => ({
        plan_id: saved.id, user_id: user.id,
        milestone_id: Number.isInteger(a.milestone_index) ? milestones?.[a.milestone_index]?.id ?? null : null,
        title: String(a.title || `Activity ${index + 1}`), description: String(a.description || ""),
        activity_date: new Date(Date.now() + Math.max(0, Math.min(13, Number(a.day_offset) || 0)) * 86400000).toISOString().slice(0, 10),
        duration_minutes: Number.isInteger(a.duration_minutes) ? Math.max(1, Math.min(1440, a.duration_minutes)) : null,
        batch_number: 1, sequence: index,
      }));
      const { error: activityError } = await supabase.from("goal_activities").insert(activityRows);
      if (activityError) throw activityError;
      toast({ title: "Goal roadmap created", description: "Your draft is saved. Review it before approving any activities." });
      setGoal("");
      await load();
    } catch (error: any) {
      toast({ title: "Could not create roadmap", description: error.message || "Please try again.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function createApprovedActivityReminders(plan: GoalPlan) {
    if (!user?.email) {
      toast({ title: "Email address required", description: "Add an email address to your RemGH account before scheduling goal activities.", variant: "destructive" });
      return;
    }

    setLoading(true);
    let created = 0;
    let failed = 0;
    try {
      const { data: activities, error: activityError } = await supabase
        .from("goal_activities")
        .select("id, title, description, activity_date, duration_minutes, reminder_id")
        .eq("plan_id", plan.id)
        .eq("user_id", user.id)
        .order("activity_date", { ascending: true })
        .order("sequence", { ascending: true });
      if (activityError) throw activityError;

      const pending = (activities ?? []).filter((activity) => !activity.reminder_id);
      for (const activity of pending) {
        const activityDay = activity.activity_date || new Date().toISOString().slice(0, 10);
        const scheduled = new Date(`${activityDay}T09:00:00+00:00`);
        if (Number.isNaN(scheduled.getTime())) {
          failed++;
          continue;
        }

        const { data, error } = await supabase.functions.invoke("create-reminder", {
          body: {
            title: activity.title,
            message: activity.description || `Goal activity: ${activity.title}`,
            delivery_channels: ["email"],
            email_recipients: [user.email],
            sms_recipients: [],
            scheduled_datetime: scheduled.toISOString(),
            timezone: "Africa/Accra",
            repeat_type: "none",
            priority: "normal",
            goal_activity_id: activity.id,
          },
        });
        if (error || data?.error || !data?.reminder?.id) {
          failed++;
          continue;
        }

        const { error: linkError } = await supabase
          .from("goal_activities")
          .update({ reminder_id: data.reminder.id, status: "approved" })
          .eq("id", activity.id)
          .eq("user_id", user.id)
          .is("reminder_id", null);
        if (linkError) {
          // Keep the reminder visible in RemGH; a retry can reconcile this activity manually.
          failed++;
        } else {
          created++;
        }
      }

      const remaining = Math.max(0, pending.length - created - failed);
      toast({
        title: created ? "Goal reminders created" : "No new reminders created",
        description: `${created} reminder(s) created. ${failed + remaining} activity reminder(s) still need attention. You can retry without recreating already linked reminders.`,
        variant: failed || remaining ? "destructive" : "default",
      });
      await load();
    } catch (error: any) {
      toast({ title: "Could not schedule goal activities", description: error.message || "Please try again.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function approvePlan(plan: GoalPlan) {
    const { error } = await supabase.from("goal_plans").update({
      status: "approved", approved_at: new Date().toISOString(),
    }).eq("id", plan.id).eq("status", "draft");
    if (error) {
      toast({ title: "Approval failed", description: error.message, variant: "destructive" });
      return;
    }
    await createApprovedActivityReminders(plan);
  }

  if (fetching) return <div className="min-h-screen"><AppHeader /><div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div></div>;

  if (goalAccess && !goalAccess.allowed) return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="container max-w-3xl py-12">
        <Card>
          <CardHeader><CardTitle>Goal Planning is currently locked</CardTitle>
            <CardDescription>{goalAccess.upgrade_message || "This feature is not enabled for your account at the moment."}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button asChild><Link to="/upgrade">View plans</Link></Button>
            <Button variant="outline" asChild><Link to="/">Back to Reminders</Link></Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="container max-w-5xl py-8 space-y-8">
        <Button variant="ghost" asChild><Link to="/"><ArrowLeft className="mr-2 h-4 w-4" />Back to Reminders</Link></Button>
        <div>
          <div className="flex items-center gap-2 text-primary"><Target className="h-6 w-6" /><span className="text-sm font-semibold">REM GH GOAL PLANNING</span></div>
          <h1 className="mt-2 text-3xl font-bold">Turn your goals into a practical plan</h1>
          <p className="mt-2 text-muted-foreground">Understand where you are, identify what is missing, and build a realistic roadmap with manageable activities.</p>
        </div>

        <Card>
          <CardHeader><CardTitle>1. Define your goal</CardTitle><CardDescription>Start with one clear outcome. You can update your profile gradually as your circumstances change.</CardDescription></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2 md:col-span-2"><Label>What do you want to achieve?</Label><Textarea value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Describe the result you want, why it matters, and what success would look like." rows={3} /></div>
            <div className="space-y-2"><Label>Goal category</Label><Select value={category} onValueChange={setCategory}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{categories.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label>Planning duration (days)</Label><Input type="number" min="1" max={maxGoalDuration} value={duration} onChange={(e) => setDuration(e.target.value)} /><p className="text-xs text-muted-foreground">{hasConfiguredGoalDurationCap ? `Your current plan allows up to ${maxGoalDuration} day(s) per goal.` : goalAccess?.tier === "premium" ? "Your Premium plan has no configured goal-duration cap." : `Your current plan allows up to ${maxGoalDuration} day(s) per goal.`}</p></div>
            <div className="space-y-2"><Label>Target date (optional)</Label><Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} /></div>
            <div className="space-y-2"><Label>Hours available each week</Label><Input type="number" min="0" max="168" value={hours} onChange={(e) => setHours(e.target.value)} /></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>2. Your strengths and circumstances</CardTitle><CardDescription>These details help assess feasibility. You can leave fields blank and complete them over time.</CardDescription></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2"><Label>Strengths and advantages</Label><Textarea value={strengths} onChange={(e) => setStrengths(e.target.value)} placeholder="Separate items with commas" /></div>
            <div className="space-y-2"><Label>Skills and qualifications</Label><Textarea value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="Separate items with commas" /></div>
            <div className="space-y-2"><Label>Experience</Label><Textarea value={experience} onChange={(e) => setExperience(e.target.value)} placeholder="Relevant work, projects or life experience" /></div>
            <div className="space-y-2"><Label>Interests</Label><Textarea value={interests} onChange={(e) => setInterests(e.target.value)} placeholder="Separate items with commas" /></div>
            <div className="space-y-2"><Label>Constraints or challenges</Label><Textarea value={constraints} onChange={(e) => setConstraints(e.target.value)} placeholder="Time, budget, access, responsibilities or other limits" /></div>
            <div className="space-y-2"><Label>Location</Label><Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, country (optional)" /></div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{profileSaved ? "Your profile details are saved and can be refined later." : "Your profile will be saved when you generate a roadmap."}</p>
          <Button onClick={generatePlan} disabled={loading || !goal.trim() || Number(duration) < 1 || Number(duration) > 3650}>
            {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Assessing and planning…</> : <><Sparkles className="mr-2 h-4 w-4" />Assess goal and build roadmap</>}
          </Button>
        </div>

        <section className="space-y-4">
          <div><h2 className="text-2xl font-bold">Your goal plans</h2><p className="text-sm text-muted-foreground">Review each roadmap before approval. Approval schedules its activities as standard RemGH email reminders at 9:00 AM Ghana time.</p></div>
          {plans.length === 0 && <Card><CardContent className="py-10 text-center text-muted-foreground">No goal plans yet. Create your first roadmap above.</CardContent></Card>}
          {plans.map((plan) => (
            <Card key={plan.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2"><CardTitle>{plan.title}</CardTitle><Badge variant={plan.status === "approved" ? "default" : "secondary"}>{plan.status}</Badge></div>
                <CardDescription>{plan.category} · {plan.duration_days} days · Created {new Date(plan.created_at).toLocaleDateString()}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p>{plan.goal_statement}</p>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-lg bg-muted p-3"><p className="text-sm font-semibold">Feasibility: {plan.assessment?.feasibility ?? "Not assessed"}</p><p className="mt-1 text-sm">{plan.assessment?.feasibility_explanation}</p></div>
                  <div className="rounded-lg bg-muted p-3"><p className="text-sm font-semibold">Advantages</p><ul className="list-disc pl-5 text-sm">{(plan.assessment?.advantages ?? []).map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>
                </div>
                <div><p className="font-semibold">Milestones</p><ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">{(plan.roadmap?.milestones ?? []).map((m: any, i: number) => <li key={i}><strong>{m.title}</strong> — {m.description}</li>)}</ol></div>
                {plan.status === "draft" && <Button onClick={() => approvePlan(plan)} disabled={loading}><CalendarDays className="mr-2 h-4 w-4" />Approve plan & schedule reminders</Button>}
                {plan.status === "approved" && <Button onClick={() => createApprovedActivityReminders(plan)} disabled={loading}><CalendarDays className="mr-2 h-4 w-4" />Create remaining activity reminders</Button>}
              </CardContent>
            </Card>
          ))}
        </section>
      </main>
    </div>
  );
}
