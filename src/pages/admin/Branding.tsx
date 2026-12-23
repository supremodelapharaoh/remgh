import { useEffect, useState } from "react";
import { Palette, Save, Loader2, Image as ImageIcon, RotateCcw } from "lucide-react";
import { adminAction } from "@/lib/useAdminAction";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

type Branding = {
  splash_logo_url: string; splash_brand_name: string; splash_headline: string;
  splash_intro: string; splash_tagline: string; splash_accent_color: string;
  splash_background_color: string; splash_surface_color: string;
};
const defaults: Branding = {
  splash_logo_url: "", splash_brand_name: "RemGH", splash_headline: "Make room for what matters.",
  splash_intro: "A little help to remember what matters, make progress on your goals, and keep moving forward.",
  splash_tagline: "Simple reminders. Clear goals. Steady progress.", splash_accent_color: "#F59E0B",
  splash_background_color: "#09090B", splash_surface_color: "#18181B",
};

export default function Branding() {
  const { toast } = useToast();
  const [form, setForm] = useState<Branding>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    adminAction<{ settings: Branding }>("get_settings").then(({ settings }) => setForm({ ...defaults, ...settings }))
      .catch((e: any) => toast({ title: "Could not load branding", description: e.message, variant: "destructive" }))
      .finally(() => setLoading(false));
  }, []);
  const set = (key: keyof Branding, value: string) => setForm(current => ({ ...current, [key]: value }));
  async function save() {
    setSaving(true);
    try {
      await adminAction("update_setting", form);
      toast({ title: "Splash branding saved", description: "The updated look will appear on the next onboarding visit." });
    } catch (e: any) {
      toast({ title: "Save failed", description: e.message, variant: "destructive" });
    } finally { setSaving(false); }
  }
  if (loading) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  return <div className="space-y-6">
    <div className="flex items-center gap-2"><Palette className="h-6 w-6 text-primary" /><div><h1 className="text-2xl font-bold">Splash Screen & Branding</h1><p className="text-sm text-muted-foreground">Customise the first impression users see when they open RemGH.</p></div></div>
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <Card><CardHeader><CardTitle>Brand identity</CardTitle><CardDescription>Use a publicly accessible image URL for your logo. Leave it blank to use the built-in RemGH mark.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2"><Label>Logo image URL</Label><Input value={form.splash_logo_url} onChange={e => set("splash_logo_url", e.target.value)} placeholder="https://example.com/remgh-logo.png" /></div>
          <div className="space-y-2"><Label>Brand name</Label><Input maxLength={40} value={form.splash_brand_name} onChange={e => set("splash_brand_name", e.target.value)} /></div>
          <div className="space-y-2"><Label>Main headline</Label><Input maxLength={90} value={form.splash_headline} onChange={e => set("splash_headline", e.target.value)} /></div>
          <div className="space-y-2"><Label>Introduction</Label><Textarea rows={3} maxLength={260} value={form.splash_intro} onChange={e => set("splash_intro", e.target.value)} /></div>
          <div className="space-y-2"><Label>Footer tagline</Label><Input maxLength={100} value={form.splash_tagline} onChange={e => set("splash_tagline", e.target.value)} /></div>
          <div className="grid gap-4 sm:grid-cols-3">
            {([["splash_accent_color","Accent colour"],["splash_background_color","Background"],["splash_surface_color","Card surface"]] as const).map(([key,label]) => <div key={key} className="space-y-2"><Label>{label}</Label><div className="flex items-center gap-2"><input aria-label={label} type="color" className="h-10 w-12 cursor-pointer rounded border bg-transparent p-1" value={form[key]} onChange={e => set(key,e.target.value)} /><Input value={form[key]} onChange={e => set(key,e.target.value)} maxLength={7} /></div></div>)}
          </div>
          <div className="flex flex-wrap gap-2"><Button onClick={save} disabled={saving}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Save branding</Button><Button variant="outline" onClick={() => setForm(defaults)}><RotateCcw className="mr-2 h-4 w-4" />Reset preview</Button></div>
        </CardContent>
      </Card>
      <Card className="overflow-hidden border-0 text-white" style={{ backgroundColor: form.splash_background_color }}>
        <CardHeader><CardTitle className="text-white">Live preview</CardTitle><CardDescription className="text-white/60">Approximation of the mobile welcome screen.</CardDescription></CardHeader>
        <CardContent><div className="rounded-[28px] border border-white/10 p-5 shadow-2xl" style={{ backgroundColor: form.splash_surface_color }}>
          <div className="flex items-center gap-3">{form.splash_logo_url ? <img src={form.splash_logo_url} alt="Brand logo preview" className="h-11 w-11 rounded-xl object-contain bg-white/10" /> : <div className="flex h-11 w-11 items-center justify-center rounded-xl font-bold text-black" style={{ backgroundColor: form.splash_accent_color }}>R</div>}<span className="text-lg font-semibold">{form.splash_brand_name || "RemGH"}</span></div>
          <div className="mt-10"><div className="mb-3 inline-flex rounded-full px-3 py-1 text-xs font-semibold text-black" style={{ backgroundColor: form.splash_accent_color }}>YOUR PERSONAL COMPANION</div><h2 className="text-3xl font-bold leading-tight">{form.splash_headline}</h2><p className="mt-3 text-sm leading-6 text-white/65">{form.splash_intro}</p></div>
          <div className="mt-8 space-y-2">{["Remember what matters","Make progress on your goals","Build a rhythm that works"].map(x=><div key={x} className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm">{x}</div>)}</div>
          <p className="mt-6 text-center text-xs text-white/45">{form.splash_tagline}</p>
        </div></CardContent>
      </Card>
    </div>
  </div>;
}
