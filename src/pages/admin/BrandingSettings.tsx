import { useEffect, useState } from "react";
import { Palette, Upload, Save, RotateCcw, Eye } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useBranding, type AppBranding } from "@/lib/branding";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const defaults: AppBranding = {
  app_name: "RemGH", tagline: "Simple reminders. Clear goals. Steady progress.", logo_url: null,
  primary_color: "#FB9904", accent_color: "#B74D0A", background_color: "#17171F",
  surface_color: "#242431", text_color: "#F7F7F7",
};
const fields: { key: keyof AppBranding; label: string; hint: string }[] = [
  { key: "primary_color", label: "Primary highlight", hint: "Buttons, progress and key actions" },
  { key: "accent_color", label: "Secondary accent", hint: "Secondary emphasis and decorative details" },
  { key: "background_color", label: "App background", hint: "Main site-wide canvas" },
  { key: "surface_color", label: "Card and panel surface", hint: "Cards, menus and elevated panels" },
  { key: "text_color", label: "Main text", hint: "Primary readable text" },
];

export default function BrandingSettings() {
  const { branding, refresh } = useBranding();
  const { toast } = useToast();
  const [form, setForm] = useState<AppBranding>(branding);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  useEffect(() => setForm(branding), [branding]);
  const set = (key: keyof AppBranding, value: string | null) => setForm(v => ({ ...v, [key]: value }));
  async function uploadLogo(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast({ title: "Choose an image file", variant: "destructive" }); return; }
    if (file.size > 2 * 1024 * 1024) { toast({ title: "Logo must be under 2 MB", variant: "destructive" }); return; }
    setUploading(true);
    const ext = file.name.split(".").pop()?.toLowerCase() || "png";
    const path = `logo-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("app-branding").upload(path, file, { upsert: true, contentType: file.type });
    if (error) toast({ title: "Logo upload failed", description: error.message, variant: "destructive" });
    else {
      const { data } = supabase.storage.from("app-branding").getPublicUrl(path);
      set("logo_url", data.publicUrl);
      toast({ title: "Logo uploaded", description: "Save branding to publish the new logo." });
    }
    setUploading(false);
  }
  async function save() {
    setSaving(true);
    const { error } = await (supabase as any).from("app_branding_settings").upsert({ id: true, ...form, updated_at: new Date().toISOString() });
    if (error) toast({ title: "Could not save branding", description: error.message, variant: "destructive" });
    else { await refresh(); toast({ title: "Branding updated", description: "The new identity is now applied across RemGH." }); }
    setSaving(false);
  }
  return <div className="mx-auto max-w-5xl space-y-6">
    <div className="flex items-center gap-3"><div className="rounded-2xl bg-primary/15 p-3"><Palette className="h-6 w-6 text-primary" /></div><div><h1 className="text-2xl font-bold">Brand & Appearance</h1><p className="text-sm text-muted-foreground">Control the identity and visual theme used throughout RemGH.</p></div></div>
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <Card><CardHeader><CardTitle>App identity</CardTitle><CardDescription>These details appear on the welcome screen, navigation and app surfaces.</CardDescription></CardHeader><CardContent className="space-y-5">
        <div className="space-y-2"><Label htmlFor="brand-name">App name</Label><Input id="brand-name" value={form.app_name} onChange={e=>set("app_name",e.target.value)} maxLength={40}/></div>
        <div className="space-y-2"><Label htmlFor="brand-tagline">Tagline</Label><Input id="brand-tagline" value={form.tagline} onChange={e=>set("tagline",e.target.value)} maxLength={100}/></div>
        <div className="space-y-2"><Label>Logo</Label><div className="flex flex-wrap items-center gap-3"><div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border bg-muted">{form.logo_url ? <img src={form.logo_url} alt="Brand logo preview" className="h-full w-full object-contain"/> : <span className="text-2xl font-black text-primary">{form.app_name.slice(0,1) || "R"}</span>}</div><div className="space-y-2"><Input aria-label="Logo image URL" placeholder="https://… or upload an image" value={form.logo_url || ""} onChange={e=>set("logo_url",e.target.value || null)}/><label className="inline-flex cursor-pointer items-center gap-2 text-sm text-primary"><Upload className="h-4 w-4"/>{uploading ? "Uploading…" : "Upload logo (PNG, SVG, JPG)" }<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" disabled={uploading} onChange={e=>void uploadLogo(e.target.files?.[0])}/></label></div></div><p className="text-xs text-muted-foreground">Transparent PNG or SVG works best. Maximum 2 MB.</p></div>
        <div className="border-t pt-5"><h3 className="mb-4 font-semibold">Colour system</h3><div className="grid gap-4 sm:grid-cols-2">{fields.map(field=><div key={field.key} className="space-y-2"><Label htmlFor={field.key}>{field.label}</Label><div className="flex items-center gap-3"><input id={field.key} type="color" value={String(form[field.key])} onChange={e=>set(field.key,e.target.value)} className="h-10 w-14 cursor-pointer rounded border bg-transparent p-1"/><Input value={String(form[field.key])} onChange={e=>set(field.key,e.target.value)} pattern="^#[0-9A-Fa-f]{6}$" maxLength={7}/></div><p className="text-xs text-muted-foreground">{field.hint}</p></div>)}</div></div>
        <div className="flex flex-wrap gap-2"><Button onClick={()=>void save()} disabled={saving||uploading}><Save className="mr-2 h-4 w-4"/>{saving?"Saving…":"Save branding"}</Button><Button variant="outline" onClick={()=>setForm(defaults)}><RotateCcw className="mr-2 h-4 w-4"/>Restore Highlight-inspired defaults</Button></div>
      </CardContent></Card>
      <Card className="h-fit overflow-hidden"><CardHeader><CardTitle className="flex items-center gap-2"><Eye className="h-4 w-4"/>Live preview</CardTitle><CardDescription>Preview of your app identity and palette.</CardDescription></CardHeader><CardContent><div className="rounded-2xl p-5" style={{background:form.background_color,color:form.text_color}}><div className="flex items-center gap-3">{form.logo_url?<img src={form.logo_url} alt="" className="h-9 w-9 rounded-lg object-contain"/>:<div className="flex h-9 w-9 items-center justify-center rounded-xl font-bold" style={{background:form.primary_color,color:"#17171F"}}>{form.app_name.slice(0,1)}</div>}<span className="font-bold">{form.app_name}</span></div><h2 className="mt-8 text-2xl font-bold leading-tight">Make time for what matters.</h2><p className="mt-2 text-sm opacity-70">{form.tagline}</p><div className="mt-7 rounded-xl p-4" style={{background:form.surface_color}}><p className="text-xs opacity-60">TODAY'S HIGHLIGHT</p><p className="mt-2 font-semibold">Focus on your priorities</p><div className="mt-4 h-2 overflow-hidden rounded-full bg-black/20"><div className="h-full w-2/3 rounded-full" style={{background:form.primary_color}}/></div></div><button className="mt-5 w-full rounded-xl px-4 py-3 text-sm font-bold" style={{background:form.primary_color,color:"#17171F"}}>Get started</button></div></CardContent></Card>
    </div>
  </div>;
}
