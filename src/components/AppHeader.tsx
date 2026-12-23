import { useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useIsAdmin } from "@/lib/useAdmin";
import { Bell, List, Plus, LogOut, LogIn, Settings, Wallet, UserRound, Target } from "lucide-react";

export default function AppHeader() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAuth();
  const { isAdmin } = useIsAdmin();

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-14 max-w-lg items-center justify-between px-4">
        <div className="flex items-center gap-2 font-semibold">
          <Bell className="h-5 w-5 text-primary" />
          <span>Email Reminder</span>
        </div>
        <nav className="flex items-center gap-1">
          <Button
            variant={location.pathname === "/" ? "default" : "ghost"}
            size="sm"
            onClick={() => navigate("/")}
          >
            <Plus className="mr-1 h-4 w-4" /> New
          </Button>
          <Button
            variant={location.pathname === "/reminders" ? "default" : "ghost"}
            size="sm"
            onClick={() => navigate("/reminders")}
          >
            <List className="mr-1 h-4 w-4" /> List
          </Button>
          {user && (
            <Button variant={location.pathname === "/goals" ? "default" : "ghost"} size="sm" onClick={() => navigate("/goals")}>
              <Target className="mr-1 h-4 w-4" /> Goals
            </Button>
          )}
          {user && (
            <Button
              variant={location.pathname === "/wallet" ? "default" : "ghost"}
              size="sm"
              onClick={() => navigate("/wallet")}
            >
              <Wallet className="mr-1 h-4 w-4" /> Wallet
            </Button>
          )}
          {user && (
            <Button variant={location.pathname === "/profile" ? "default" : "ghost"} size="icon" aria-label="My profile" onClick={() => navigate("/profile")}>
              <UserRound className="h-4 w-4" />
            </Button>
          )}
          {isAdmin && (
            <Button variant="ghost" size="sm" onClick={() => navigate("/admin")}>
              <Settings className="mr-1 h-4 w-4" /> Admin
            </Button>
          )}
          {user ? (
            <Button variant="ghost" size="icon" onClick={signOut}>
              <LogOut className="h-4 w-4" />
            </Button>
          ) : (
            <Button variant="ghost" size="icon" onClick={() => navigate("/auth")}>
              <LogIn className="h-4 w-4" />
            </Button>
          )}
        </nav>
      </div>
    </header>
  );
}
