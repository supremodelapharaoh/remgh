import { useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useIsAdmin } from "@/lib/useAdmin";
import { useImpersonation } from "@/lib/impersonation";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger,
} from "@/components/ui/sidebar";
import { NavLink } from "@/components/NavLink";
import {
  LayoutDashboard, Bell, Users, Mail, FileText, ScrollText, Shield, ArrowLeft, Plug, ShieldCheck, SlidersHorizontal, Bot,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const adminItems = [
  { title: "Dashboard", url: "/admin", icon: LayoutDashboard },
  { title: "Reminders", url: "/admin/reminders", icon: Bell },
  { title: "Moderation", url: "/admin/moderation", icon: ShieldCheck },
  { title: "Users & Roles", url: "/admin/users", icon: Users },
  { title: "Email Settings", url: "/admin/email", icon: Mail },
  { title: "Templates", url: "/admin/templates", icon: FileText },
  { title: "Logs", url: "/admin/logs", icon: ScrollText },
  { title: "Integrations", url: "/admin/integrations", icon: Plug },
  { title: "Feature Access", url: "/admin/feature-access", icon: SlidersHorizontal },
  { title: "AI Gateway", url: "/admin/ai-gateway", icon: Bot },
  { title: "Guest Controls", url: "/admin/guests", icon: Shield },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { active: isImpersonating } = useImpersonation();

  useEffect(() => {
    if (isImpersonating) {
      navigate("/");
      return;
    }
    if (!authLoading && !adminLoading && (!user || !isAdmin)) {
      navigate("/");
    }
  }, [user, isAdmin, authLoading, adminLoading, isImpersonating, navigate]);

  if (authLoading || adminLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user || !isAdmin) return null;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <Sidebar>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Admin Panel</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {adminItems.map((item) => (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton asChild>
                        <NavLink
                          to={item.url}
                          end={item.url === "/admin"}
                          className="hover:bg-sidebar-accent/50"
                          activeClassName="bg-sidebar-accent text-sidebar-primary font-medium"
                        >
                          <item.icon className="mr-2 h-4 w-4" />
                          <span>{item.title}</span>
                        </NavLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
        <main className="flex-1">
          <header className="h-14 flex items-center border-b px-4 gap-2 bg-card">
            <SidebarTrigger />
            <Button variant="ghost" size="sm" onClick={() => navigate("/")}>
              <ArrowLeft className="mr-1 h-4 w-4" /> Back to App
            </Button>
          </header>
          <div className="p-6">
            <Outlet />
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
