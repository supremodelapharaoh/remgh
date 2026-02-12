import { useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { Bell, List, Plus, LogOut } from "lucide-react";

export default function AppHeader() {
  const navigate = useNavigate();
  const location = useLocation();
  const { signOut } = useAuth();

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
          <Button variant="ghost" size="icon" onClick={signOut}>
            <LogOut className="h-4 w-4" />
          </Button>
        </nav>
      </div>
    </header>
  );
}
