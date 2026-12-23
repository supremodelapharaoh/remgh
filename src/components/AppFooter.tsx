import { useBranding } from "@/lib/branding";
export default function AppFooter(){
 const {branding}=useBranding();
 const year=new Date().getFullYear();
 const note=(branding.footer_copyright||"© {year} {app}. All rights reserved.").split("{year}").join(String(year)).split("{app}").join(branding.app_name);
 return <footer className="border-t border-border/60 px-5 py-5 text-center text-xs tracking-wide text-muted-foreground"><span>{note}</span></footer>;
}
