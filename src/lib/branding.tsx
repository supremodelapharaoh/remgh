import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

export type AppBranding = {
  app_name: string;
  tagline: string;
  logo_url: string | null;
  primary_color: string;
  accent_color: string;
  background_color: string;
  surface_color: string;
  text_color: string;
};

const defaults: AppBranding = {
  app_name: "RemGH",
  tagline: "Simple reminders. Clear goals. Steady progress.",
  logo_url: null,
  primary_color: "#FB9904",
  accent_color: "#B74D0A",
  background_color: "#17171F",
  surface_color: "#242431",
  text_color: "#F7F7F7",
};

function hexToHsl(hex: string) {
  const clean = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "39 100% 50%";
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

type BrandingContextValue = { branding: AppBranding; loading: boolean; refresh: () => Promise<void> };
const BrandingContext = createContext<BrandingContextValue>({ branding: defaults, loading: true, refresh: async () => {} });

export function BrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<AppBranding>(defaults);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    const { data, error } = await (supabase as any).from("app_branding_settings").select("*").eq("id", true).maybeSingle();
    if (!error && data) setBranding({ ...defaults, ...data });
    setLoading(false);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--primary", hexToHsl(branding.primary_color));
    root.style.setProperty("--accent", hexToHsl(branding.accent_color));
    root.style.setProperty("--background", hexToHsl(branding.background_color));
    root.style.setProperty("--card", hexToHsl(branding.surface_color));
    root.style.setProperty("--popover", hexToHsl(branding.surface_color));
    root.style.setProperty("--foreground", hexToHsl(branding.text_color));
    root.style.setProperty("--card-foreground", hexToHsl(branding.text_color));
    root.style.setProperty("--popover-foreground", hexToHsl(branding.text_color));
    root.style.setProperty("--primary-foreground", "20 10% 8%");
    root.style.setProperty("--secondary", "240 8% 18%");
    root.style.setProperty("--secondary-foreground", "0 0% 96%");
    root.style.setProperty("--muted", "240 8% 18%");
    root.style.setProperty("--muted-foreground", "240 6% 68%");
    root.style.setProperty("--border", "240 7% 25%");
    root.style.setProperty("--input", "240 7% 25%");
    root.style.setProperty("--ring", hexToHsl(branding.primary_color));
    root.style.setProperty("--sidebar-background", hexToHsl(branding.background_color));
    root.style.setProperty("--sidebar-foreground", hexToHsl(branding.text_color));
    root.style.setProperty("--sidebar-primary", hexToHsl(branding.primary_color));
    root.style.setProperty("--sidebar-primary-foreground", "20 10% 8%");
    root.style.setProperty("--sidebar-accent", "240 8% 18%");
    root.style.setProperty("--sidebar-accent-foreground", hexToHsl(branding.text_color));
    root.style.setProperty("--sidebar-border", "240 7% 25%");
  }, [branding]);
  const value = useMemo(() => ({ branding, loading, refresh }), [branding, loading, refresh]);
  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>;
}
export const useBranding = () => useContext(BrandingContext);
