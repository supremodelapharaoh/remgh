import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import AppHeader from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { requestRemGhAi } from "@/lib/ai-gateway";
import { Loader2, UserRound, ShieldCheck, BriefcaseBusiness, Sparkles, Linkedin, FileText } from "lucide-react";

type ProfileForm = {
  full_name: string;
  phone_number: string;
  bio: string;
  location: string;
  occupation: string;
  industry: string;
  education: string;
  experience: string;
  skills: string;
  strengths: string;
  interests: string;
  personal_goals: string;
  constraints: string;
  preferred_hours_per_week: string;
  ai_personalization_enabled: boolean;
  linkedin_url: string;
};

const emptyProfile: ProfileForm = {
  full_name: "", phone_number: "", bio: "", location: "", occupation: "", industry: "",
  education: "", experience: "", skills: "", strengths: "", interests: "", personal_goals: "",
  constraints: "", preferred_hours_per_week: "", ai_personalization_enabled: false, linkedin_url: "",
};

const splitList = (value: string) => value.split(",").map((item) => item.trim()).filter(Boolean);
const joinList = (value: string[] | null | undefined) => (value ?? []).join(", ");

function normalizeGhanaPhone(raw: string): string | null {
  const digits = raw.replace(/[\s\-()]/g, "");
  if (/^0\d{9}$/.test(digits)) return "233" + digits.slice(1);
  if (/^233\d{9}$/.test(digits)) return digits;
  if (/^\+233\d{9}$/.test(digits)) return digits.slice(1);
  return null;
}

export default function Profile() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState<ProfileForm>(emptyProfile);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [storedPhone, setStoredPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changingEmail, setChangingEmail] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [linkedinProfileText, setLinkedinProfileText] = useState("");
  const [importingLinkedin, setImportingLinkedin] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function loadProfile() {
      setLoading(true);
      const [{ data: row, error }, { data: goalProfile }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle(),
        supabase.from("goal_planning_profiles").select("*").eq("user_id", user!.id).maybeSingle(),
      ]);
      if (!active) return;
      if (error) {
        toast({ title: "Could not load profile", description: error.message, variant: "destructive" });
        setLoading(false);
        return;
      }
      const phone = row?.phone_number ?? "";
      setStoredPhone(phone);
      setProfile({
        full_name: row?.full_name ?? user!.user_metadata?.full_name ?? "",
        phone_number: phone.startsWith("unknown_") ? "" : phone,
        bio: row?.bio ?? "",
        location: row?.location || goalProfile?.location || "",
        occupation: row?.occupation ?? "",
        industry: row?.industry ?? "",
        education: row?.education ?? "",
        experience: row?.experience || goalProfile?.experience || "",
        skills: joinList(row?.skills?.length ? row.skills : goalProfile?.skills),
        strengths: joinList(row?.strengths?.length ? row.strengths : goalProfile?.strengths),
        interests: joinList(row?.interests?.length ? row.interests : goalProfile?.interests),
        personal_goals: joinList(row?.personal_goals),
        constraints: row?.constraints || goalProfile?.constraints || "",
        preferred_hours_per_week: (row?.preferred_hours_per_week ?? goalProfile?.preferred_hours_per_week)?.toString() ?? "",
        ai_personalization_enabled: row?.ai_personalization_enabled ?? false,
        linkedin_url: row?.linkedin_url ?? "",
      });
      setLoading(false);
    }
    loadProfile();
    return () => { active = false; };
  }, [user, toast]);

  const completion = useMemo(() => {
    const checks = [
      !!profile.full_name.trim(), !!profile.phone_number.trim(), !!profile.location.trim(),
      !!profile.occupation.trim(), !!profile.skills.trim(), !!profile.interests.trim(),
      !!profile.personal_goals.trim(),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [profile]);

  function update<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) {
    setProfile((current) => ({ ...current, [key]: value }));
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      let phoneToSave = storedPhone || `unknown_${user.id}`;
      if (profile.phone_number.trim()) {
        const normalized = normalizeGhanaPhone(profile.phone_number);
        if (!normalized) throw new Error("Enter a valid Ghana phone number, e.g. 0241234567.");
        if (normalized !== storedPhone) {
          const { data: existing, error: lookupError } = await supabase
            .from("profiles").select("id").eq("phone_number", normalized).neq("id", user.id).maybeSingle();
          if (lookupError) throw lookupError;
          if (existing) throw new Error("This phone number is already registered to another account.");
        }
        phoneToSave = normalized;
      }

      const hours = profile.preferred_hours_per_week.trim() ? Number(profile.preferred_hours_per_week) : null;
      if (hours !== null && (!Number.isFinite(hours) || hours < 0 || hours > 168)) {
        throw new Error("Available hours per week must be between 0 and 168.");
      }

      const profilePayload = {
        id: user.id,
        email: user.email ?? null,
        full_name: profile.full_name.trim(),
        phone_number: phoneToSave,
        bio: profile.bio.trim(),
        location: profile.location.trim(),
        occupation: profile.occupation.trim(),
        industry: profile.industry.trim(),
        education: profile.education.trim(),
        experience: profile.experience.trim(),
        skills: splitList(profile.skills),
        strengths: splitList(profile.strengths),
        interests: splitList(profile.interests),
        personal_goals: splitList(profile.personal_goals),
        constraints: profile.constraints.trim(),
        preferred_hours_per_week: hours,
        ai_personalization_enabled: profile.ai_personalization_enabled,
        linkedin_url: profile.linkedin_url.trim() || null,
        profile_completed_at: completion >= 70 ? new Date().toISOString() : undefined,
      };
      const { data: updatedProfile, error } = await supabase
        .from("profiles")
        .update(profilePayload)
        .eq("id", user.id)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!updatedProfile) throw new Error("Your profile record was not found. Please refresh and try again.");

      setStoredPhone(phoneToSave);
      queryClient.setQueryData(["profile-phone-completion", user.id], !phoneToSave || phoneToSave.startsWith("unknown_"));
      toast({ title: "Profile saved", description: "Your information has been updated." });
    } catch (error: any) {
      toast({ title: "Could not save profile", description: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }


  async function importLinkedInProfile() {
    if (!user) return;
    const url = profile.linkedin_url.trim();
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      toast({ title: "Check your LinkedIn URL", description: "Enter a valid public LinkedIn profile URL.", variant: "destructive" });
      return;
    }
    if (!["linkedin.com", "www.linkedin.com"].includes(parsedUrl.hostname.toLowerCase()) || !/^\/(in|pub)\//i.test(parsedUrl.pathname)) {
      toast({ title: "Check your LinkedIn URL", description: "Enter a valid public LinkedIn profile URL.", variant: "destructive" });
      return;
    }
    const sourceText = linkedinProfileText.trim();
    if (sourceText.length < 100) {
      toast({ title: "Add your LinkedIn profile content", description: "Paste your LinkedIn profile text or an exported profile. RemGH cannot reliably read LinkedIn pages directly.", variant: "destructive" });
      return;
    }
    setImportingLinkedin(true);
    try {
      const response = await requestRemGhAi("linkedin_profile_import", {
        linkedin_url: url, profile_text: sourceText,
        instruction: "Extract only facts explicitly stated in this supplied profile. Return one JSON object with keys full_name, bio, location, occupation, industry, education, experience, skills, strengths, interests. Use strings for scalar fields and arrays of strings for list fields. Use empty values when unknown. Do not infer sensitive traits or invent facts."
      });
      const raw = response.content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
      const extracted: Record<string, unknown> = JSON.parse(raw);
      const scalar = (key: string) => typeof extracted[key] === "string" ? extracted[key].trim() : "";
      const list = (key: string) => Array.isArray(extracted[key]) ? extracted[key].filter((item) => typeof item === "string").map((item) => item.trim()).filter(Boolean).join(", ") : "";
      const next = {
        ...profile, full_name: profile.full_name || scalar("full_name"), bio: profile.bio || scalar("bio"),
        location: profile.location || scalar("location"), occupation: profile.occupation || scalar("occupation"),
        industry: profile.industry || scalar("industry"), education: profile.education || scalar("education"),
        experience: profile.experience || scalar("experience"), skills: profile.skills || list("skills"),
        strengths: profile.strengths || list("strengths"), interests: profile.interests || list("interests"),
      };
      setProfile(next);
      const { error } = await supabase.from("profiles").update({
        linkedin_url: url, full_name: next.full_name, bio: next.bio, location: next.location,
        occupation: next.occupation, industry: next.industry, education: next.education,
        experience: next.experience, skills: splitList(next.skills), strengths: splitList(next.strengths),
        interests: splitList(next.interests), linkedin_imported_at: new Date().toISOString(),
      }).eq("id", user.id);
      if (error) throw error;
      setLinkedinProfileText("");
      toast({ title: "LinkedIn information imported", description: "Empty profile fields were filled. Review and edit them before saving." });
    } catch (error) {
      toast({ title: "LinkedIn import could not be completed", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    } finally { setImportingLinkedin(false); }
  }

  async function changeEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!newEmail.trim() || newEmail.trim().toLowerCase() === user?.email?.toLowerCase()) return;
    setChangingEmail(true);
    const { error } = await supabase.auth.updateUser({ email: newEmail.trim() });
    setChangingEmail(false);
    if (error) {
      toast({ title: "Email change failed", description: error.message, variant: "destructive" });
      return;
    }
    setNewEmail("");
    toast({ title: "Confirm your new email", description: "Supabase has sent a confirmation message. Your sign-in email changes after verification." });
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!user?.email) return;
    if (newPassword.length < 8) {
      toast({ title: "Password too short", description: "Use at least 8 characters.", variant: "destructive" });
      return;
    }
    setChangingPassword(true);
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });
    if (verifyError) {
      setChangingPassword(false);
      toast({ title: "Current password not verified", description: verifyError.message, variant: "destructive" });
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setChangingPassword(false);
    if (error) {
      toast({ title: "Password change failed", description: error.message, variant: "destructive" });
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    toast({ title: "Password updated", description: "Your password has been changed." });
  }

  if (loading) {
    return <div className="min-h-screen bg-background"><AppHeader /><div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin" /></div></div>;
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div>
          <h1 className="text-2xl font-bold">My Profile</h1>
          <p className="text-sm text-muted-foreground">Manage your account and the information RemGH can use to personalise your experience.</p>
          <div className="mt-4 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${completion}%` }} /></div>
            <span className="text-sm font-medium">{completion}% complete</span>
          </div>
        </div>

        <form onSubmit={saveProfile} className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="h-5 w-5" /> Personal information</CardTitle><CardDescription>Basic details and personal context. Existing information has been retained where available.</CardDescription></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="full_name">Full name</Label><Input id="full_name" value={profile.full_name} onChange={(e) => update("full_name", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="phone_number">Phone number</Label><Input id="phone_number" type="tel" placeholder="0241234567" value={profile.phone_number} onChange={(e) => update("phone_number", e.target.value)} /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="bio">About me</Label><Textarea id="bio" value={profile.bio} onChange={(e) => update("bio", e.target.value)} placeholder="A short introduction about yourself" /></div>
              <div className="space-y-2"><Label htmlFor="location">Location</Label><Input id="location" value={profile.location} onChange={(e) => update("location", e.target.value)} placeholder="City, country" /></div>
              <div className="space-y-2"><Label htmlFor="hours">Available hours per week</Label><Input id="hours" type="number" min="0" max="168" step="0.5" value={profile.preferred_hours_per_week} onChange={(e) => update("preferred_hours_per_week", e.target.value)} placeholder="e.g. 10" /></div>
            </CardContent>
          </Card>

          
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Linkedin className="h-5 w-5" /> LinkedIn profile import</CardTitle>
              <CardDescription>Use information you provide from LinkedIn to prefill your RemGH professional profile.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2"><Label htmlFor="linkedin_url">LinkedIn profile URL</Label><Input id="linkedin_url" type="url" placeholder="https://www.linkedin.com/in/your-profile" value={profile.linkedin_url} onChange={(e) => update("linkedin_url", e.target.value)} /></div>
              <div className="space-y-2">
                <Label htmlFor="linkedin_profile_text">LinkedIn profile content</Label>
                <Textarea id="linkedin_profile_text" rows={7} value={linkedinProfileText} onChange={(e) => setLinkedinProfileText(e.target.value)} placeholder="Paste the text from your LinkedIn About, Experience, Education and Skills sections here..." />
                <p className="text-xs text-muted-foreground">LinkedIn restricts automated access to profile pages, so a URL alone cannot reliably import profile details. Paste your profile text or content from a LinkedIn data export. RemGH sends it to the configured AI service only when you click Import.</p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">Only empty profile fields are filled. Existing information is preserved.</p>
                <Button type="button" variant="outline" onClick={importLinkedInProfile} disabled={importingLinkedin || !profile.linkedin_url.trim() || linkedinProfileText.trim().length < 100}>
                  {importingLinkedin ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
                  {importingLinkedin ? "Importing..." : "Import profile with AI"}
                </Button>
              </div>
            </CardContent>
          </Card>
<Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><BriefcaseBusiness className="h-5 w-5" /> Professional background</CardTitle><CardDescription>Skills and experience help relevant AI features avoid generic recommendations.</CardDescription></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="occupation">Occupation / role</Label><Input id="occupation" value={profile.occupation} onChange={(e) => update("occupation", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="industry">Industry</Label><Input id="industry" value={profile.industry} onChange={(e) => update("industry", e.target.value)} /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="education">Education and qualifications</Label><Textarea id="education" value={profile.education} onChange={(e) => update("education", e.target.value)} /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="experience">Experience</Label><Textarea id="experience" value={profile.experience} onChange={(e) => update("experience", e.target.value)} /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="skills">Skills (comma-separated)</Label><Textarea id="skills" value={profile.skills} onChange={(e) => update("skills", e.target.value)} placeholder="Project management, Excel, communication" /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="strengths">Strengths (comma-separated)</Label><Textarea id="strengths" value={profile.strengths} onChange={(e) => update("strengths", e.target.value)} /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="interests">Interests (comma-separated)</Label><Textarea id="interests" value={profile.interests} onChange={(e) => update("interests", e.target.value)} /></div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5" /> Goals and AI personalisation</CardTitle><CardDescription>You control whether eligible AI features may reuse your saved profile information. You can change this choice at any time.</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2"><Label htmlFor="personal_goals">Personal and professional goals (comma-separated)</Label><Textarea id="personal_goals" value={profile.personal_goals} onChange={(e) => update("personal_goals", e.target.value)} placeholder="Grow my business, improve my career, learn a new skill" /></div>
              <div className="space-y-2"><Label htmlFor="constraints">Limitations or preferences AI should consider</Label><Textarea id="constraints" value={profile.constraints} onChange={(e) => update("constraints", e.target.value)} placeholder="Time, budget, location or other practical constraints" /></div>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3">
                <input type="checkbox" className="mt-1 h-4 w-4" checked={profile.ai_personalization_enabled} onChange={(e) => update("ai_personalization_enabled", e.target.checked)} />
                <span><span className="block text-sm font-medium">Allow AI personalisation</span><span className="block text-sm text-muted-foreground">Allow eligible RemGH AI features to use this saved profile information when generating personalised assistance.</span></span>
              </label>
            </CardContent>
          </Card>

          <div className="flex justify-end"><Button type="submit" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{saving ? "Saving..." : "Save profile"}</Button></div>
        </form>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5" /> Account and security</CardTitle><CardDescription>Your sign-in email and password are managed securely through Supabase Authentication.</CardDescription></CardHeader>
          <CardContent className="space-y-6">
            <form onSubmit={changeEmail} className="space-y-3">
              <div className="space-y-1"><Label>Current email</Label><p className="text-sm text-muted-foreground">{user?.email ?? "No email address"}</p></div>
              <div className="space-y-2"><Label htmlFor="new_email">New email address</Label><Input id="new_email" type="email" autoComplete="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="new@example.com" required /></div>
              <Button type="submit" variant="outline" disabled={changingEmail || !newEmail.trim()}>{changingEmail && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Change email</Button>
            </form>
            <div className="border-t" />
            <form onSubmit={changePassword} className="space-y-3">
              <div className="space-y-2"><Label htmlFor="current_password">Current password</Label><Input id="current_password" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></div>
              <div className="space-y-2"><Label htmlFor="new_password">New password</Label><Input id="new_password" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 8 characters" required /></div>
              <Button type="submit" variant="outline" disabled={changingPassword || !currentPassword || newPassword.length < 8}>{changingPassword && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Update password</Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
