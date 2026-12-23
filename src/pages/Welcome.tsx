import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useBranding } from "@/lib/branding";
import { checkFeatureEntitlement, type FeatureEntitlement } from "@/lib/entitlements";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ArrowRight, Bell, Bot, Crown, Sparkles, Target, Check } from "lucide-react";
type PathChoice="reminders"|"goals"|"both";type FirstStep="reminder"|"goal";const GOAL_KEY="remgh_onboarding_goal_draft";
export default function Welcome({onComplete}:{onComplete:()=>void}){
 const {user}=useAuth();const {branding}=useBranding();const navigate=useNavigate();
 const [path,setPath]=useState<PathChoice|null>(()=>{const s=localStorage.getItem("remgh_onboarding_path");return s==="reminders"||s==="goals"||s==="both"?s:null;});
 const [firstStep,setFirstStep]=useState<FirstStep>(()=>localStorage.getItem("remgh_onboarding_path")==="goals"||localStorage.getItem("remgh_onboarding_first_step")==="goal"?"goal":"reminder");
 const [goal,setGoal]=useState(()=>localStorage.getItem(GOAL_KEY)||"");const [access,setAccess]=useState<FeatureEntitlement|null>(null);const [checking,setChecking]=useState(false);const [saving,setSaving]=useState(false);const [error,setError]=useState("");
 useEffect(()=>{if(!user||(path!=="goals"&&path!=="both"))return;let active=true;setChecking(true);checkFeatureEntitlement("ai.goal_planning").then(v=>{if(active)setAccess(v);}).catch(()=>{if(active)setAccess(null);}).finally(()=>{if(active)setChecking(false);});return()=>{active=false;};},[path,user?.id]);
 function choose(v:PathChoice){setPath(v);setFirstStep(v==="goals"?"goal":"reminder");localStorage.setItem("remgh_onboarding_first_step",v==="goals"?"goal":"reminder");localStorage.setItem("remgh_onboarding_path",v);}
 async function proceed(){setError("");if(!path){setError("Choose how you would like RemGH to help.");return;}if(firstStep==="goal"&&!goal.trim()){setError("Tell your AI companion what you want to achieve.");return;}
  if(firstStep==="goal")localStorage.setItem(GOAL_KEY,goal.trim());else localStorage.setItem("reminder_draft",JSON.stringify({title:"My first RemGH reminder",message:"",emailRecipients:user?.email?[user.email]:[],smsRecipients:[],time:"09:00",timezone:"Africa/Accra",repeatType:"none",priority:"normal",channelEmail:true,channelSms:false}));
  if(firstStep==="goal"&&!user){navigate("/auth");return;}setSaving(true);
  try {
   if(user){const {error:e}=await supabase.from("profiles").update({onboarding_path:path,onboarding_completed_at:new Date().toISOString()}).eq("id",user.id);if(e)throw e;}
   else localStorage.setItem("remgh_onboarding_completed_v1","true");
   localStorage.removeItem("remgh_onboarding_deferred_v1");
   setSaving(false);onComplete();if(firstStep==="goal")navigate("/goals",{state:{onboarding:true}});else navigate("/reminders");
  } catch(e) {
   console.error("Unable to save onboarding progress:",e);
   setSaving(false);setError("We couldn't save your onboarding progress. You can try again or skip setup and use RemGH now.");
  }
 }
 function skipOnboarding(){
  localStorage.setItem("remgh_onboarding_deferred_v1","true");
  if(firstStep==="goal"&&goal.trim())localStorage.setItem(GOAL_KEY,goal.trim());
  onComplete();
  navigate("/reminders");
 }
 const limit=access?.max_goal_duration_days??(access?.tier==="free"?3:null);const planText=access?.tier==="free"?(limit!=null?`Your Free plan allows goals up to ${limit} day(s). Premium offers longer goal timelines and expanded AI planning, subject to current plan settings.`:"Your Free plan has configured AI Goal Planning limits. Review Premium options at any time."):"Your Premium access follows the goal-planning allowance configured for your account.";
 const choices=[{value:"reminders" as const,label:"Stay organised",desc:"Remember tasks, dates and the little things.",Icon:Bell,number:"01"},{value:"goals" as const,label:"Make progress",desc:"Turn an ambition into a practical roadmap.",Icon:Target,number:"02"},{value:"both" as const,label:"Do both",desc:"Bring everyday plans and bigger goals together.",Icon:Sparkles,number:"03"}];
 return <main className="relative min-h-screen overflow-hidden px-4 py-8 text-foreground sm:px-8 sm:py-12"><div className="relative mx-auto flex min-h-[calc(100vh-4rem)] max-w-6xl items-center justify-center">
  <section className="w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/10 bg-[#191920] shadow-[0_40px_100px_-35px_rgba(0,0,0,.95),inset_0_1px_0_rgba(255,255,255,.12)]">
   <div className="grid lg:grid-cols-[.88fr_1.12fr]">
    <div className="relative flex flex-col justify-between overflow-hidden bg-[linear-gradient(150deg,#343039_0%,#211f25_48%,#17171d_100%)] p-7 sm:p-10 lg:p-12">
     <div className="pointer-events-none absolute inset-0 opacity-40" style={{backgroundImage:"linear-gradient(115deg,transparent 20%,rgba(255,255,255,.07) 20.2%,transparent 20.7%),radial-gradient(ellipse at 18% 0%,rgba(218,178,103,.2),transparent 55%)"}}/>
     <div className="relative flex items-center gap-3">{branding.logo_url?<img src={branding.logo_url} alt="" className="h-11 w-11 rounded-xl object-contain shadow-lg"/>:<div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-gradient-to-br from-[#f7e7bc] via-[#c39b58] to-[#6c4b20] text-[#241b10] shadow-lg"><Bell className="h-5 w-5 metallic-icon"/></div>}<div><div className="text-lg font-bold tracking-tight metallic-text">{branding.app_name}</div><div className="text-[10px] uppercase tracking-[.22em] text-white/45">PERSONAL PLANNING</div></div></div>
     <div className="relative my-12 lg:my-20"><div className="mb-5 text-[11px] font-semibold uppercase tracking-[.28em] text-[#c6a66b]">A considered way to move forward</div><h1 className="app-display max-w-lg text-white">Make room for what <span className="metallic-text">matters.</span></h1><p className="mt-6 max-w-md text-sm leading-7 text-white/60 sm:text-base">A calmer place to organise your day, give your ambitions direction, and make progress that feels like yours.</p></div>
     <div className="relative flex items-center gap-3 border-t border-white/10 pt-5"><Bot className="metallic-icon h-5 w-5 text-[#d8bd85]"/><p className="max-w-sm text-xs leading-5 text-white/50">Your AI companion helps with the planning. Every choice and every next step stays yours.</p></div>
    </div>
    <div className="bg-[linear-gradient(145deg,#24232b,#1b1a20_70%)] p-6 sm:p-10 lg:p-12">
     <div className="mb-8 flex items-start gap-4"><div className="mt-1"><div className="text-[10px] font-semibold uppercase tracking-[.25em] text-[#bfa06a]">A good place to begin</div><h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">Hello{user?.user_metadata?.full_name?`, ${user.user_metadata.full_name.split(" ")[0]}`:" there"}.</h2><p className="mt-2 text-sm text-white/55">What would you like a hand with?</p></div></div>
     <div className="divide-y divide-white/10 border-y border-white/10">
      {choices.map(({value,label,desc,Icon,number})=><button key={value} type="button" onClick={()=>choose(value)} className={`group flex w-full items-center gap-4 py-5 text-left transition-colors ${path===value?"bg-white/[.045]":"hover:bg-white/[.025]"}`}><span className="w-7 text-[11px] font-semibold tracking-widest text-[#9a835e]">{number}</span><Icon className={`metallic-icon h-5 w-5 shrink-0 ${path===value?"text-[#f1d8a0]":"text-[#9c8b70]"}`}/><span className="min-w-0 flex-1"><span className={`block font-semibold ${path===value?"metallic-text":"text-white"}`}>{label}</span><span className="mt-1 block text-sm text-white/45">{desc}</span></span><span className={`h-4 w-4 rounded-full border ${path===value?"border-[#d8b878] bg-[#d8b878] shadow-[inset_0_0_0_3px_#25232a]":"border-white/25"}`}/></button>)}
     </div>
     {path&&<div className="mt-6 space-y-4">
      {path==="both"&&<div><p className="mb-2 text-xs font-medium uppercase tracking-wider text-white/45">Start with</p><div className="flex gap-5"><button type="button" onClick={()=>setFirstStep("reminder")} className={firstStep==="reminder"?"metallic-text text-sm":"text-sm text-white/50"}>Reminder</button><button type="button" onClick={()=>setFirstStep("goal")} className={firstStep==="goal"?"metallic-text text-sm":"text-sm text-white/50"}>Goal</button></div></div>}
      {firstStep==="goal"?<div className="space-y-3"><label htmlFor="welcome-goal" className="text-sm text-white/75">What is one thing you would like to achieve?</label><Textarea id="welcome-goal" rows={3} value={goal} onChange={e=>{setGoal(e.target.value);localStorage.setItem(GOAL_KEY,e.target.value);}} placeholder="e.g. Grow my business, learn a skill, or prepare for a career change" className="border-white/10 bg-black/20 text-white placeholder:text-white/30"/>{user?<div className="border-l-2 border-[#b99a65] pl-3 text-xs leading-5 text-white/55"><div className="mb-1 flex items-center gap-2 font-semibold metallic-text"><Crown className="h-4 w-4 metallic-icon"/>Your plan access</div>{checking?"Checking your current plan…":access?planText:"Your access will be checked when you open Goal Planning."} {access?.tier==="free"&&<button type="button" className="ml-1 text-[#d8bd85] underline" onClick={()=>navigate("/upgrade")}>View Premium</button>}</div>:<p className="text-xs text-white/45">Sign in or create a free account to save your goal and check available planning limits.</p>}</div>:<p className="text-xs leading-5 text-white/45">We'll prepare your first reminder. You can choose its date, time and delivery method next.</p>}
      {error&&<div role="alert" className="rounded-xl border border-red-400/25 bg-red-950/25 p-3 text-sm leading-6 text-red-200">{error}</div>}
      <Button className="h-12 w-full rounded-xl border border-[#f0d9a7]/30 bg-gradient-to-b from-[#f5dfad] via-[#c69d5b] to-[#89612e] font-semibold text-[#21190e] shadow-[0_9px_22px_-9px_rgba(205,165,96,.65)] hover:brightness-105" onClick={firstStep==="goal"&&user&&access&&!access.allowed?()=>navigate("/upgrade"):proceed} disabled={saving||checking}>{saving?"Getting things ready…":firstStep==="goal"&&!user?"Continue to sign in":firstStep==="goal"&&access&&!access.allowed?"View Premium options":firstStep==="goal"?"Start my first goal":"Create my first reminder"}<ArrowRight className="ml-2 h-4 w-4"/></Button>
     </div>}
     <div className="mt-6 flex flex-col gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-[11px] text-white/35">{branding.tagline}</span>
      <button type="button" onClick={skipOnboarding} disabled={saving} className="self-start text-xs font-medium text-white/55 underline decoration-white/25 underline-offset-4 transition-colors hover:text-[#f0d9a7] disabled:opacity-40 sm:self-auto">Skip setup and go to RemGH</button>
     </div>
    </div>
   </div>
  </section>
 </div></main>;
}
