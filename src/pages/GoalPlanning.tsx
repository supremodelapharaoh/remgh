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

type GoalActivity = {
  id: string; plan_id: string; title: string; description: string;
  activity_date: string | null; duration_minutes: number | null;
  status: "proposed" | "approved" | "completed" | "missed" | "skipped";
  reminder_id: string | null; sequence: number; batch_number: number;
};
type GoalActivityAdjustment = {
  id: string; activity_id: string; proposed_date: string; rationale: string; status: "pending" | "approved" | "rejected";
};
type GoalActivityBatch = {
  id: string; plan_id: string; batch_number: number; start_date: string; end_date: string;
  summary: string; status: "proposed" | "approved";
};
type GoalPlanVersion = { id: string; plan_id: string; version_number: number; change_reason: string; snapshot: any; created_at: string };
type GoalPlanProposal = { id: string; plan_id: string; proposed_title: string; proposed_assessment: any; proposed_roadmap: any; rationale: string; status: "pending" | "approved" | "rejected"; created_at: string };
type GoalPlan = {
  id: string; title: string; category: string; goal_statement: string; duration_days: number; target_date: string | null;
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
  const [activitiesByPlan, setActivitiesByPlan] = useState<Record<string, GoalActivity[]>>({});
  const [adjustmentsByActivity, setAdjustmentsByActivity] = useState<Record<string, GoalActivityAdjustment[]>>({});
  const [batchesByPlan, setBatchesByPlan] = useState<Record<string, GoalActivityBatch[]>>({});
  const [versionsByPlan, setVersionsByPlan] = useState<Record<string, GoalPlanVersion[]>>({});
  const [proposalsByPlan, setProposalsByPlan] = useState<Record<string, GoalPlanProposal[]>>({});
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [profileSaved, setProfileSaved] = useState(false);
  const [goalAccess, setGoalAccess] = useState<FeatureEntitlement | null>(null);
  const maxGoalDuration = goalAccess?.max_goal_duration_days ?? (goalAccess?.tier === "premium" ? 3650 : 3);
  const hasConfiguredGoalDurationCap = goalAccess?.max_goal_duration_days != null;

  async function load() {
    if (!user) return;
    const [{ data: profile }, { data: sharedProfile }, { data: savedPlans }, { data: savedActivities }, { data: savedAdjustments }, { data: savedBatches }, { data: savedVersions }, { data: savedProposals }, entitlement] = await Promise.all([
      supabase.from("goal_planning_profiles").select("*").eq("user_id", user.id).maybeSingle(),
      supabase.from("profiles").select("strengths, skills, experience, interests, constraints, preferred_hours_per_week, location, ai_personalization_enabled").eq("id", user.id).maybeSingle(),
      supabase.from("goal_plans").select("*").order("updated_at", { ascending: false }),
      supabase.from("goal_activities").select("*").order("activity_date", { ascending: true }).order("sequence", { ascending: true }),
      supabase.from("goal_activity_adjustments").select("*").order("created_at", { ascending: false }),
      supabase.from("goal_activity_batches").select("*").order("batch_number", { ascending: true }),
      supabase.from("goal_plan_versions").select("*").order("version_number", { ascending: false }),
      supabase.from("goal_plan_regeneration_proposals").select("*").order("created_at", { ascending: false }),
      checkFeatureEntitlement("ai.goal_planning"),
    ]);
    setGoalAccess(entitlement);
    const configuredMax = entitlement.max_goal_duration_days ?? (entitlement.tier === "premium" ? 3650 : 3);
    setDuration((current) => String(Math.min(Math.max(1, Number(current) || 3), configuredMax)));
    if (profile || sharedProfile?.ai_personalization_enabled) {
      const mayReuseSharedProfile = sharedProfile?.ai_personalization_enabled === true;
      setStrengths(((mayReuseSharedProfile && sharedProfile.strengths?.length ? sharedProfile.strengths : profile?.strengths) ?? []).join(", "));
      setSkills(((mayReuseSharedProfile && sharedProfile.skills?.length ? sharedProfile.skills : profile?.skills) ?? []).join(", "));
      setExperience((mayReuseSharedProfile && sharedProfile.experience ? sharedProfile.experience : profile?.experience) ?? "");
      setInterests(((mayReuseSharedProfile && sharedProfile.interests?.length ? sharedProfile.interests : profile?.interests) ?? []).join(", "));
      setConstraints((mayReuseSharedProfile && sharedProfile.constraints ? sharedProfile.constraints : profile?.constraints) ?? "");
      setHours((mayReuseSharedProfile && sharedProfile.preferred_hours_per_week != null ? sharedProfile.preferred_hours_per_week : profile?.preferred_hours_per_week)?.toString() ?? "5");
      setLocation((mayReuseSharedProfile && sharedProfile.location ? sharedProfile.location : profile?.location) ?? "");
      setProfileSaved(!!profile);
    }
    setPlans((savedPlans ?? []) as GoalPlan[]);
    const activityGroups: Record<string, GoalActivity[]> = {};
    for (const activity of (savedActivities ?? []) as GoalActivity[]) {
      (activityGroups[activity.plan_id] ??= []).push(activity);
    }
    setActivitiesByPlan(activityGroups);
    const adjustmentGroups: Record<string, GoalActivityAdjustment[]> = {};
    for (const adjustment of (savedAdjustments ?? []) as GoalActivityAdjustment[]) {
      (adjustmentGroups[adjustment.activity_id] ??= []).push(adjustment);
    }
    setAdjustmentsByActivity(adjustmentGroups);
    const batchGroups: Record<string, GoalActivityBatch[]> = {};
    for (const batch of (savedBatches ?? []) as GoalActivityBatch[]) {
      (batchGroups[batch.plan_id] ??= []).push(batch);
    }
    setBatchesByPlan(batchGroups);
    const versionGroups: Record<string, GoalPlanVersion[]> = {};
    for (const version of (savedVersions ?? []) as GoalPlanVersion[]) (versionGroups[version.plan_id] ??= []).push(version);
    setVersionsByPlan(versionGroups);
    const proposalGroups: Record<string, GoalPlanProposal[]> = {};
    for (const proposal of (savedProposals ?? []) as GoalPlanProposal[]) (proposalGroups[proposal.plan_id] ??= []).push(proposal);
    setProposalsByPlan(proposalGroups);
    setFetching(false);
  }

  useEffect(() => { void load(); }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    const savedGoal = localStorage.getItem("remgh_onboarding_goal_draft");
    if (savedGoal) {
      setGoal(savedGoal);
      localStorage.removeItem("remgh_onboarding_goal_draft");
    }
  }, [user?.id]);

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
    const todayDate = new Date().toISOString().slice(0, 10);
    const daysUntilTarget = targetDate
      ? Math.floor((Date.parse(`${targetDate}T00:00:00Z`) - Date.parse(`${todayDate}T00:00:00Z`)) / 86400000) + 1
      : requestedDuration;
    if (daysUntilTarget < 1) {
      toast({ title: "Target date has passed", description: "Choose a target date today or later.", variant: "destructive" });
      return;
    }
    const firstBatchDays = Math.min(14, requestedDuration, daysUntilTarget);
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
      const profileCompletedAt = new Date().toISOString();
      const { error: profileError } = await supabase.from("goal_planning_profiles").upsert({
        user_id: user.id, ...profile, profile_completed_at: profileCompletedAt,
      });
      if (profileError) throw profileError;

      // Keep the shared profile current while preserving the user's separate AI-personalization consent.
      const { error: sharedProfileError } = await supabase.from("profiles").update({
        strengths: profile.strengths,
        skills: profile.skills,
        experience: profile.experience,
        interests: profile.interests,
        constraints: profile.constraints,
        location: profile.location,
        preferred_hours_per_week: profile.preferred_hours_per_week,
        profile_completed_at: profileCompletedAt,
      }).eq("id", user.id);
      if (sharedProfileError) throw sharedProfileError;
      setProfileSaved(true);

      const response = await requestRemGhAi("goal_planning", {
        task: "Create a realistic goal assessment and strategic roadmap. Return ONLY valid JSON matching the requested schema.",
        goal: { statement: goal.trim(), category, duration_days: requestedDuration, target_date: targetDate || null },
        user_profile: profile,
        planning_rules: [
          "Be specific to the user's stated goal, strengths, experience, skills, interests, constraints and available weekly hours.",
          "Identify current advantages, capability gaps, feasibility, risks and practical ways to close gaps.",
          "Return a strategic roadmap with milestones for the full goal duration.",
          `Return a detailed activity batch for only the first ${firstBatchDays} days. Further batches will be planned progressively.`,
          `Each activity must include title, description, day_offset (integer from 0 to ${firstBatchDays - 1}), duration_minutes and milestone_index (zero-based or null).`,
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
      if (!Array.isArray(plan.milestones) || !Array.isArray(plan.activities) ||
          plan.activities.length < 1 || plan.activities.length > 40) {
        throw new Error("The AI returned an incomplete roadmap or an invalid first activity batch. Please try again.");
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

      const activityRows = plan.activities.map((a: any, index: number) => {
        const offset = Number(a.day_offset);
        const minutes = Number(a.duration_minutes);
        if (!String(a.title || "").trim() || !Number.isInteger(offset) || offset < 0 || offset >= firstBatchDays ||
            !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
          throw new Error(`Activity ${index + 1} has an invalid title, date offset, or duration. Please regenerate the roadmap.`);
        }
        return {
          plan_id: saved.id, user_id: user.id,
          milestone_id: Number.isInteger(a.milestone_index) ? milestones?.[a.milestone_index]?.id ?? null : null,
          title: String(a.title).trim().slice(0, 180), description: String(a.description || "").trim().slice(0, 3000),
          activity_date: new Date(Date.parse(`${todayDate}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10),
          duration_minutes: minutes,
          batch_number: 1, sequence: index,
        };
      });
      const { error: activityError } = await supabase.from("goal_activities").insert(activityRows);
      if (activityError) throw activityError;
      const batchStart = todayDate;
      const batchEnd = new Date(Date.parse(`${batchStart}T00:00:00Z`) + (firstBatchDays - 1) * 86400000).toISOString().slice(0, 10);
      const { error: batchError } = await supabase.from("goal_activity_batches").insert({
        plan_id: saved.id, user_id: user.id, batch_number: 1,
        start_date: batchStart, end_date: batchEnd,
        summary: `Initial ${firstBatchDays}-day activity batch`, status: "proposed",
      });
      if (batchError) throw batchError;
      toast({ title: "Goal roadmap created", description: "Your draft is saved. Review it before approving any activities." });
      setGoal("");
      await load();
    } catch (error: any) {
      toast({ title: "Could not create roadmap", description: error.message || "Please try again.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function updateActivityProgress(activity: GoalActivity, status: "completed" | "missed" | "skipped") {
    if (!user) return;
    const { error } = await supabase.from("goal_activities").update({
      status,
      completed_at: status === "completed" ? new Date().toISOString() : null,
    }).eq("id", activity.id).eq("user_id", user.id);
    if (error) {
      toast({ title: "Could not update activity", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: status === "completed" ? "Activity completed" : status === "missed" ? "Activity marked as missed" : "Activity skipped" });
    await load();
  }

  async function suggestActivityAdjustment(plan: GoalPlan, activity: GoalActivity) {
    if (!user) return;
    setLoading(true);
    try {
      const { data: profile } = await supabase.from("goal_planning_profiles")
        .select("preferred_hours_per_week,constraints,location")
        .eq("user_id", user.id).maybeSingle();
      const response = await requestRemGhAi("goal_planning", {
        task: "Suggest one realistic recovery adjustment for this missed goal activity. Do not change anything or create reminders. Return only valid JSON.",
        goal: { title: plan.title, statement: plan.goal_statement, category: plan.category, duration_days: plan.duration_days },
        missed_activity: {
          title: activity.title, description: activity.description,
          original_date: activity.activity_date, duration_minutes: activity.duration_minutes,
        },
        today_in_ghana: new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Accra" }),
        user_constraints: profile ?? {},
        rules: [
          "Choose a new date on or after today_in_ghana, in YYYY-MM-DD format.",
          "Keep the original activity outcome; simplify it only if the user's constraints make that necessary.",
          "Give a concise explanation for the suggested date and any adjustment.",
          "This is a proposal only. The user must approve it before any activity date or reminder is changed.",
        ],
        output_schema: { proposed_date: "YYYY-MM-DD", rationale: "string" },
      });
      const suggestion = parseJson(response.content);
      const proposedDate = String(suggestion.proposed_date || "");
      const parsedProposedDate = new Date(`${proposedDate}T00:00:00`);
      const todayInGhana = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Accra" });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(proposedDate) ||
          Number.isNaN(parsedProposedDate.getTime()) ||
          parsedProposedDate.toISOString().slice(0, 10) !== proposedDate ||
          proposedDate < todayInGhana) {
        throw new Error("The AI did not return a valid future date. Please try again.");
      }
      const { error } = await supabase.from("goal_activity_adjustments").insert({
        user_id: user.id, plan_id: plan.id, activity_id: activity.id,
        original_date: activity.activity_date, proposed_date: suggestion.proposed_date,
        rationale: String(suggestion.rationale || "Suggested recovery date."),
      });
      if (error) throw error;
      toast({ title: "Adjustment suggestion ready", description: "Review the proposed date before approving it." });
      await load();
    } catch (error: any) {
      toast({ title: "Could not prepare an adjustment", description: error.message || "Please try again.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function reviewActivityAdjustment(adjustment: GoalActivityAdjustment, approve: boolean) {
    if (!user) return;
    setLoading(true);
    try {
      if (approve) {
        const { data, error } = await supabase.rpc("approve_goal_activity_adjustment", {
          p_adjustment_id: adjustment.id,
        });
        if (error) throw error;
        const result = data as { reminder_rescheduled?: boolean } | null;
        toast({
          title: "Adjustment approved",
          description: result?.reminder_rescheduled
            ? "The activity date and its still-pending RemGH reminder were moved to the approved date."
            : "The activity date was updated. Its earlier reminder was already sent or was no longer queued, so its delivery history was left unchanged.",
        });
      } else {
        const { error } = await supabase.from("goal_activity_adjustments")
          .update({ status: "rejected", reviewed_at: new Date().toISOString() })
          .eq("id", adjustment.id).eq("user_id", user.id).eq("status", "pending");
        if (error) throw error;
        toast({ title: "Suggestion declined", description: "The activity remains marked as missed." });
      }
      await load();
    } catch (error: any) {
      toast({ title: "Could not review suggestion", description: error.message || "Please try again.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function createApprovedActivityReminders(plan: GoalPlan, batchNumber = 1) {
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
        .select("id, title, description, activity_date, duration_minutes, reminder_id, batch_number")
        .eq("plan_id", plan.id)
        .eq("user_id", user.id)
        .eq("batch_number", batchNumber)
        .order("activity_date", { ascending: true })
        .order("sequence", { ascending: true });
      if (activityError) throw activityError;

      const pending = (activities ?? []).filter((activity) => !activity.reminder_id && activity.batch_number === batchNumber);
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
    const approvedAt = new Date().toISOString();
    const { error } = await supabase.from("goal_plans").update({
      status: "approved", approved_at: approvedAt,
    }).eq("id", plan.id).eq("status", "draft");
    if (error) {
      toast({ title: "Approval failed", description: error.message, variant: "destructive" });
      return;
    }
    const { error: batchApprovalError } = await supabase.from("goal_activity_batches").update({
      status: "approved", approved_at: approvedAt,
    }).eq("plan_id", plan.id).eq("batch_number", 1).eq("status", "proposed");
    if (batchApprovalError) {
      toast({ title: "Batch approval failed", description: batchApprovalError.message, variant: "destructive" });
      return;
    }
    await createApprovedActivityReminders(plan, 1);
  }

  const addDays = (date: string, days: number) =>
    new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

  async function generateNextActivityBatch(plan: GoalPlan, requestedDays: 14 | 28) {
    if (!user || !goalAccess?.allowed) return;
    const batches = batchesByPlan[plan.id] ?? [];
    const lastBatch = [...batches].sort((a, b) => b.batch_number - a.batch_number)[0];
    if (!lastBatch || lastBatch.status !== "approved") {
      toast({ title: "Approve the previous batch first", description: "New activity batches are generated in sequence.", variant: "destructive" });
      return;
    }
    const outstandingReminders = (activitiesByPlan[plan.id] ?? []).filter(
      (activity) => activity.batch_number === lastBatch.batch_number && !activity.reminder_id,
    );
    if (outstandingReminders.length > 0) {
      toast({
        title: "Finish scheduling the previous batch first",
        description: `${outstandingReminders.length} activity reminder(s) are still unlinked. Retry reminders for the previous batch before generating another batch.`,
        variant: "destructive",
      });
      return;
    }
    const batchNumber = lastBatch.batch_number + 1;
    const planStart = plan.created_at.slice(0, 10);
    const durationEnd = addDays(planStart, Math.max(0, plan.duration_days - 1));
    const planEnd = plan.target_date && plan.target_date < durationEnd ? plan.target_date : durationEnd;
    const startDate = addDays(lastBatch.end_date, 1);
    if (startDate > planEnd) {
      toast({ title: "Goal timeline complete", description: "There are no remaining days in this goal's planned duration." });
      return;
    }
    const requestedEnd = addDays(startDate, requestedDays - 1);
    const endDate = requestedEnd > planEnd ? planEnd : requestedEnd;
    const actualDays = Math.floor((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000) + 1;

    setLoading(true);
    try {
      const { data: profile, error: profileError } = await supabase.from("goal_planning_profiles").select("*")
        .eq("user_id", user.id).maybeSingle();
      if (profileError) throw profileError;
      const { data: milestones, error: milestoneError } = await supabase.from("goal_milestones").select("id,title,description,target_date,sequence")
        .eq("plan_id", plan.id).eq("user_id", user.id).order("sequence");
      if (milestoneError) throw milestoneError;
      const recentActivities = (activitiesByPlan[plan.id] ?? []).slice(-30).map((activity) => ({
        title: activity.title, date: activity.activity_date, status: activity.status,
        duration_minutes: activity.duration_minutes,
      }));
      const response = await requestRemGhAi("goal_planning", {
        task: "Create the next sequential detailed activity batch for this existing goal. Return only valid JSON. Do not rewrite earlier activities or create reminders.",
        goal: { title: plan.title, statement: plan.goal_statement, category: plan.category, duration_days: plan.duration_days, plan_end_date: planEnd },
        batch: { number: batchNumber, start_date: startDate, end_date: endDate, number_of_days: actualDays },
        user_profile: profile ?? {},
        milestones: milestones ?? [],
        previous_activity_history: recentActivities,
        planning_rules: [
          "Plan only activities within the supplied batch start_date and end_date.",
          "Use day_offset as an integer from 0 to number_of_days minus 1, relative to batch start_date.",
          "Build on previous progress; do not repeat completed, skipped, or still-relevant earlier activities.",
          "Account for missed activities and any already approved recovery dates.",
          "Respect the user's available weekly hours and stated constraints.",
          "Distribute work realistically across the batch; include rest or review days when appropriate.",
          "Link each activity to a milestone_index from the supplied milestone list, or null.",
          "Do not invent external contacts, vacancies, costs, credentials, or facts.",
          "This batch is a proposal only. The user must approve it before reminders are created.",
        ],
        output_schema: {
          summary: "string",
          activities: [{ title: "string", description: "string", day_offset: "integer", duration_minutes: "integer", milestone_index: "integer|null" }],
        },
      });
      const generated = parseJson(response.content);
      if (!Array.isArray(generated.activities) || generated.activities.length < 1 || generated.activities.length > 40) {
        throw new Error("The AI returned an invalid activity batch. Please try again.");
      }
      const validActivities = generated.activities.map((activity: any, index: number) => {
        const offset = Number(activity.day_offset);
        const minutes = Number(activity.duration_minutes);
        if (!Number.isInteger(offset) || offset < 0 || offset >= actualDays ||
            !String(activity.title || "").trim() || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
          throw new Error(`Activity ${index + 1} is missing a valid title, date offset, or duration.`);
        }
        const milestoneIndex = activity.milestone_index;
        const milestoneId = Number.isInteger(milestoneIndex) ? milestones?.[milestoneIndex]?.id ?? null : null;
        return {
          plan_id: plan.id, user_id: user.id, batch_number: batchNumber, sequence: index,
          milestone_id: milestoneId,
          title: String(activity.title).trim().slice(0, 180),
          description: String(activity.description || "").trim().slice(0, 3000),
          activity_date: addDays(startDate, offset),
          duration_minutes: minutes,
          status: "proposed" as const,
        };
      });
      const { error: batchError } = await supabase.from("goal_activity_batches").insert({
        plan_id: plan.id, user_id: user.id, batch_number: batchNumber,
        start_date: startDate, end_date: endDate,
        summary: String(generated.summary || `Activities for ${startDate} to ${endDate}`).slice(0, 1000),
        status: "proposed",
      });
      if (batchError) {
        if (batchError.code === "23505") throw new Error("This next batch has already been generated. Refresh the page to review it.");
        throw batchError;
      }
      const { error: activityError } = await supabase.from("goal_activities").insert(validActivities);
      if (activityError) {
        await supabase.from("goal_activity_batches").delete().eq("plan_id", plan.id).eq("batch_number", batchNumber);
        throw activityError;
      }
      toast({ title: "Next activity batch is ready", description: "Review the proposed activities and approve the batch when you're ready." });
      await load();
    } catch (error: any) {
      toast({ title: "Could not generate the next batch", description: error.message || "Please try again.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function approveActivityBatch(plan: GoalPlan, batch: GoalActivityBatch) {
    if (!user || batch.status !== "proposed") return;
    setLoading(true);
    try {
      const { error } = await supabase.from("goal_activity_batches").update({
        status: "approved", approved_at: new Date().toISOString(),
      }).eq("id", batch.id).eq("user_id", user.id).eq("status", "proposed");
      if (error) throw error;
      await load();
      await createApprovedActivityReminders(plan, batch.batch_number);
    } catch (error: any) {
      toast({ title: "Could not approve this batch", description: error.message || "Please try again.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }


  async function proposeRoadmapRegeneration(plan: GoalPlan) {
    if (!user || !goalAccess?.allowed) return;
    setLoading(true);
    try {
      const [{ data: milestones, error: milestoneError }, { data: activities, error: activityError }, { data: profile }] = await Promise.all([
        supabase.from("goal_milestones").select("title,description,target_date,sequence").eq("plan_id", plan.id).eq("user_id", user.id).order("sequence"),
        supabase.from("goal_activities").select("title,description,activity_date,duration_minutes,status,batch_number").eq("plan_id", plan.id).eq("user_id", user.id).order("activity_date"),
        supabase.from("goal_planning_profiles").select("*").eq("user_id", user.id).maybeSingle(),
      ]);
      if (milestoneError) throw milestoneError;
      if (activityError) throw activityError;
      const response = await requestRemGhAi("goal_planning", {
        task: "Propose a refreshed strategic roadmap for this existing goal. Return only valid JSON. Do not change the goal duration, target date, milestones table, existing activities, activity dates, or reminders.",
        current_goal: { title: plan.title, statement: plan.goal_statement, category: plan.category, duration_days: plan.duration_days, target_date: plan.target_date },
        current_assessment: plan.assessment, current_roadmap: plan.roadmap, milestones: milestones ?? [],
        activity_progress: (activities ?? []).map((a) => ({ title: a.title, date: a.activity_date, status: a.status, batch: a.batch_number })),
        user_profile: profile ?? {},
        rules: ["Build on completed progress and account for missed or skipped work.", "Keep the existing goal outcome and timeline unchanged.", "Do not repeat completed work as new tasks.", "Identify updated feasibility, advantages, gaps, risks and assumptions.", "This is a proposal only; do not claim that any data or reminders have changed."],
        output_schema: { title: "string", rationale: "string", assessment: { feasibility: "low|medium|high", feasibility_explanation: "string", advantages: ["string"], gaps: ["string"], risks: ["string"], assumptions: ["string"] }, roadmap: { strategic_direction: "string", phases: [{ title: "string", focus: "string", outcome: "string" }], next_review_in_days: "integer" } },
      });
      const proposed = parseJson(response.content);
      if (!proposed.title || !proposed.assessment || !proposed.roadmap?.strategic_direction || !Array.isArray(proposed.roadmap?.phases) || !proposed.roadmap.phases.length) throw new Error("The AI returned an incomplete roadmap proposal. Please try again.");
      const { error } = await supabase.from("goal_plan_regeneration_proposals").insert({
        plan_id: plan.id, user_id: user.id, proposed_title: String(proposed.title).slice(0, 180),
        proposed_assessment: proposed.assessment, proposed_roadmap: proposed.roadmap, rationale: String(proposed.rationale || "Updated strategic roadmap proposal."),
      });
      if (error) throw error;
      toast({ title: "Roadmap revision proposed", description: "Your current roadmap remains unchanged until you approve the proposal." });
      await load();
    } catch (error: any) {
      toast({ title: "Could not prepare roadmap revision", description: error.message || "Please try again.", variant: "destructive" });
    } finally { setLoading(false); }
  }

  async function reviewRoadmapProposal(proposal: GoalPlanProposal, approve: boolean) {
    if (!user || proposal.status !== "pending") return;
    setLoading(true);
    try {
      if (approve) {
        const { data, error } = await supabase.rpc("approve_goal_plan_regeneration", { p_proposal_id: proposal.id });
        if (error) throw error;
        const result = data as { archived_version?: number; current_version?: number } | null;
        toast({ title: "Roadmap revision approved", description: `Previous roadmap archived as version ${result?.archived_version ?? "—"}. Current version is ${result?.current_version ?? "updated"}. Existing activities and reminders were preserved.` });
      } else {
        const { error } = await supabase.from("goal_plan_regeneration_proposals").update({ status: "rejected", reviewed_at: new Date().toISOString() }).eq("id", proposal.id).eq("user_id", user.id).eq("status", "pending");
        if (error) throw error;
        toast({ title: "Roadmap proposal declined", description: "Your current roadmap remains unchanged." });
      }
      await load();
    } catch (error: any) {
      toast({ title: "Could not review roadmap proposal", description: error.message || "Please try again.", variant: "destructive" });
    } finally { setLoading(false); }
  }

  if (fetching) return <div className="min-h-screen"><AppHeader /><div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div></div>;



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

        {goalAccess && !goalAccess.allowed && <Card>
          <CardHeader><CardTitle>Creating new goal plans is currently locked</CardTitle>
            <CardDescription>{goalAccess.upgrade_message || "This feature is not enabled for your account at the moment."} Your saved goal plans and progress remain available below.</CardDescription>
          </CardHeader>
          <CardContent><Button asChild><Link to="/upgrade">View plans</Link></Button></CardContent>
        </Card>}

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
          <Button onClick={generatePlan} disabled={loading || !goalAccess?.allowed || !goal.trim() || Number(duration) < 1 || Number(duration) > maxGoalDuration}>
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
                <div className="rounded-lg border p-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div><p className="font-semibold">Roadmap versions</p><p className="text-xs text-muted-foreground">Regeneration archives the previous plan before applying an approved revision.</p></div>
                    <Button size="sm" variant="outline" disabled={loading || !goalAccess?.allowed || !["approved","active"].includes(plan.status) || (proposalsByPlan[plan.id] ?? []).some((proposal) => proposal.status === "pending")} onClick={() => proposeRoadmapRegeneration(plan)}><Sparkles className="mr-2 h-4 w-4" />{(proposalsByPlan[plan.id] ?? []).some((proposal) => proposal.status === "pending") ? "Proposal awaiting review" : "Propose roadmap refresh"}</Button>
                  </div>
                  {(proposalsByPlan[plan.id] ?? []).filter((proposal) => proposal.status === "pending").map((proposal) => (
                    <div key={proposal.id} className="rounded-md bg-muted p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2"><p className="font-semibold">Proposed: {proposal.proposed_title}</p><Badge variant="secondary">Awaiting approval</Badge></div>
                      <p className="text-sm">{proposal.rationale}</p>
                      <p className="text-sm font-medium">Feasibility: {proposal.proposed_assessment?.feasibility ?? "Not assessed"}</p>
                      <p className="text-sm">{proposal.proposed_assessment?.feasibility_explanation}</p>
                      <p className="text-sm font-semibold">Proposed strategic direction</p>
                      <p className="text-sm">{proposal.proposed_roadmap?.strategic_direction}</p>
                      <p className="text-sm font-semibold">Proposed phases</p>
                      <ol className="list-decimal pl-5 text-sm">{(proposal.proposed_roadmap?.phases ?? []).map((phase: any, i: number) => <li key={i}><strong>{phase.title}</strong> — {phase.focus} <span className="text-muted-foreground">({phase.outcome})</span></li>)}</ol>
                      <p className="text-xs text-muted-foreground">Approval archives the previous roadmap. Existing milestones, activities, progress and reminders are not rewritten by this revision.</p>
                      <div className="flex flex-wrap gap-2"><Button size="sm" disabled={loading} onClick={() => reviewRoadmapProposal(proposal, true)}>Approve revision</Button><Button size="sm" variant="outline" disabled={loading} onClick={() => reviewRoadmapProposal(proposal, false)}>Decline</Button></div>
                    </div>
                  ))}
                  <details className="text-sm">
                    <summary className="cursor-pointer font-medium">View archived versions ({(versionsByPlan[plan.id] ?? []).length})</summary>
                    <div className="mt-2 space-y-2">{(versionsByPlan[plan.id] ?? []).map((version) => (
                      <div key={version.id} className="rounded-md bg-muted p-3">
                        <p className="font-semibold">Version {version.version_number} · {new Date(version.created_at).toLocaleString()}</p>
                        <p className="text-muted-foreground">{version.change_reason}</p>
                        <p className="mt-1">Title: {version.snapshot?.plan?.title ?? "Saved version"}</p>
                        <p>Feasibility: {version.snapshot?.plan?.assessment?.feasibility ?? "Not recorded"}</p>
                        <p>Milestones: {version.snapshot?.milestones?.length ?? 0} · Activities: {version.snapshot?.activities?.length ?? 0} · Batches: {version.snapshot?.batches?.length ?? 0}</p>
                      </div>
                    ))}{(versionsByPlan[plan.id] ?? []).length === 0 && <p className="text-muted-foreground">No archived versions yet. The first approved regeneration will preserve the current plan here.</p>}</div>
                  </details>
                </div>
                <div className="space-y-4">
                  <p className="font-semibold">Activity batches & progress</p>
                  {(batchesByPlan[plan.id] ?? []).map((batch) => {
                    const batchActivities = (activitiesByPlan[plan.id] ?? []).filter((activity) => activity.batch_number === batch.batch_number);
                    return (
                      <div key={batch.id} className="rounded-lg border p-3 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold">Batch {batch.batch_number} · {batch.start_date} to {batch.end_date}</p>
                            <p className="text-sm text-muted-foreground">{batch.summary}</p>
                          </div>
                          <Badge variant={batch.status === "approved" ? "default" : "secondary"}>{batch.status}</Badge>
                        </div>
                        {batchActivities.map((activity) => (
                          <div key={activity.id} className="rounded-md bg-muted/50 p-3 space-y-2">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-medium">{activity.title}</p>
                                {activity.description && <p className="text-sm text-muted-foreground">{activity.description}</p>}
                                <p className="text-xs text-muted-foreground">{activity.activity_date || "Date not set"}{activity.duration_minutes ? ` · ${activity.duration_minutes} min` : ""}</p>
                              </div>
                              <Badge variant={activity.status === "completed" ? "default" : activity.status === "missed" ? "destructive" : "secondary"}>{activity.status}</Badge>
                            </div>
                            {batch.status === "approved" && ["approved", "active"].includes(plan.status) && activity.status !== "completed" && activity.status !== "skipped" && (
                              <div className="flex flex-wrap gap-2">
                                <Button size="sm" variant="outline" disabled={loading} onClick={() => updateActivityProgress(activity, "completed")}>Mark complete</Button>
                                {activity.status !== "missed" && <Button size="sm" variant="outline" disabled={loading} onClick={() => updateActivityProgress(activity, "missed")}>Mark missed</Button>}
                                <Button size="sm" variant="ghost" disabled={loading} onClick={() => updateActivityProgress(activity, "skipped")}>Skip</Button>
                              </div>
                            )}
                            {activity.status === "missed" && !(adjustmentsByActivity[activity.id] ?? []).some((a) => a.status === "pending") && (
                              <Button size="sm" variant="outline" disabled={loading} onClick={() => suggestActivityAdjustment(plan, activity)}>Ask AI to suggest a new date</Button>
                            )}
                            {(adjustmentsByActivity[activity.id] ?? []).filter((a) => a.status === "pending").map((adjustment) => (
                              <div key={adjustment.id} className="rounded-md bg-muted p-3 space-y-2">
                                <p className="text-sm font-semibold">AI recovery suggestion: {adjustment.proposed_date}</p>
                                <p className="text-sm">{adjustment.rationale}</p>
                                <p className="text-xs text-muted-foreground">Nothing changes until you approve this suggestion.</p>
                                <div className="flex flex-wrap gap-2">
                                  <Button size="sm" disabled={loading} onClick={() => reviewActivityAdjustment(adjustment, true)}>Approve new date</Button>
                                  <Button size="sm" variant="outline" disabled={loading} onClick={() => reviewActivityAdjustment(adjustment, false)}>Decline</Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ))}
                        {batch.status === "proposed" && ["approved", "active"].includes(plan.status) && (
                          <Button size="sm" disabled={loading} onClick={() => approveActivityBatch(plan, batch)}>Approve batch & schedule reminders</Button>
                        )}
                        {batch.status === "approved" && batchActivities.some((activity) => !activity.reminder_id) && (
                          <Button size="sm" variant="outline" disabled={loading} onClick={() => createApprovedActivityReminders(plan, batch.batch_number)}>Retry remaining reminders for this batch</Button>
                        )}
                      </div>
                    );
                  })}
                  {(batchesByPlan[plan.id] ?? []).length === 0 && <p className="text-sm text-muted-foreground">No activity batches are saved for this plan yet.</p>}
                  {["approved", "active"].includes(plan.status) && (batchesByPlan[plan.id] ?? []).every((batch) => batch.status === "approved") && (
                    <div className="rounded-lg border border-dashed p-3 space-y-2">
                      <p className="text-sm text-muted-foreground">Generate the next 2–4 weeks of activities when you're ready. The next batch builds on your recorded progress and remains a proposal until you approve it.</p>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" disabled={loading} onClick={() => generateNextActivityBatch(plan, 14)}>Generate next 2 weeks</Button>
                        <Button size="sm" variant="outline" disabled={loading} onClick={() => generateNextActivityBatch(plan, 28)}>Generate next 4 weeks</Button>
                      </div>
                    </div>
                  )}
                </div>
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
