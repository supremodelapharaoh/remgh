import { useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useIsAdmin } from "@/lib/useAdmin";
import { useBranding } from "@/lib/branding";
import { Bell, List, Plus, LogOut, LogIn, Settings, Wallet, UserRound, Target } from "lucide-react";

export default function AppHeader() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAuth();
  const { isAdmin } = useIsAdmin();
  const { branding } = useBranding();
  return <header className="border-b border-border/80 bg-card/90 backdrop-blur-xl">
    <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4">
      <button type="button" onClick={()=>navigate("/")} className="flex min-w-0 items-center gap-2 font-semibold tracking-tight">
        {branding.logo_url ? <img src={branding.logo_url} alt="" className="h-8 w-8 rounded-lg object-contain"/> : <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-sm font-black text-primary-foreground"><Bell className="h-4 w-4"/></span>}
        <span className="truncate">{branding.app_name}</span>
      </button>
      <nav className="flex items-center gap-1 overflow-x-auto">
        <Button variant={location.pathname==="/"?"default":"ghost"} size="sm" onClick={()=>navigate("/")}><Plus className="mr-1 h-4 w-4"/>New</Button>
        <Button variant={location.pathname==="/reminders"?"default":"ghost"} size="sm" onClick={()=>navigate("/reminders")}><List className="mr-1 h-4 w-4"/>List</Button>
        {user&&<Button variant={location.pathname==="/goals"?"default":"ghost"} size="sm" onClick={()=>navigate("/goals")}><Target className="mr-1 h-4 w-4"/>Goals</Button>}
        {user&&<Button variant={location.pathname==="/wallet"?"default":"ghost"} size="sm" onClick={()=>navigate("/wallet")}><Wallet className="mr-1 h-4 w-4"/>Wallet</Button>}
        {user&&<Button variant={location.pathname==="/profile"?"default":"ghost"} size="icon" aria-label="My profile" onClick={()=>navigate("/profile")}><UserRound className="h-4 w-4"/></Button>}
        {isAdmin&&<Button variant="ghost" size="sm" onClick={()=>navigate("/admin")}><Settings className="mr-1 h-4 w-4"/>Admin</Button>}
        {user?<Button variant="ghost" size="icon" aria-label="Sign out" onClick={signOut}><LogOut className="h-4 w-4"/></Button>:<Button variant="ghost" size="icon" aria-label="Sign in" onClick={()=>navigate("/auth")}><LogIn className="h-4 w-4"/></Button>}
      </nav>
    </div>
  </header>;
}
