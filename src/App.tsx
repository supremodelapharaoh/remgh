import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider, RequireAuth } from "@/lib/auth";
import { ImpersonationProvider } from "@/lib/impersonation";
import { BrandingProvider } from "@/lib/branding";
import ImpersonationBanner from "@/components/ImpersonationBanner";
import Auth from "./pages/Auth";
import FirstRunEntry from "./pages/FirstRunEntry";
import Reminders from "./pages/Reminders";
import Success from "./pages/Success";
import NotFound from "./pages/NotFound";
import AdminLayout from "./pages/admin/AdminLayout";
import Dashboard from "./pages/admin/Dashboard";
import AdminReminders from "./pages/admin/AdminReminders";
import Moderation from "./pages/admin/Moderation";
import UsersRoles from "./pages/admin/UsersRoles";
import UserDetail from "./pages/admin/UserDetail";
import EmailSettings from "./pages/admin/EmailSettings";
import Templates from "./pages/admin/Templates";
import Logs from "./pages/admin/Logs";
import GuestControls from "./pages/admin/GuestControls";
import Diagnostics from "./pages/admin/Diagnostics";
import Integrations from "./pages/admin/Integrations";
import FeatureAccess from "./pages/admin/FeatureAccess";
import AiGatewayAdmin from "./pages/admin/AiGatewayAdmin";
import BrandingSettings from "./pages/admin/BrandingSettings";
import Upgrade from "./pages/Upgrade";
import Wallet from "./pages/Wallet";
import RsvpAction from "./pages/RsvpAction";
import CalendarDownload from "./pages/CalendarDownload";
import GoalPlanning from "./pages/GoalPlanning";
import Profile from "./pages/Profile";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrandingProvider>
        <BrowserRouter>
          <AuthProvider>
            <ImpersonationProvider>
              <ImpersonationBanner />
              <Routes>
                <Route path="/auth" element={<Auth />} />
                <Route path="/" element={<FirstRunEntry />} />
                <Route path="/reminders" element={<Reminders />} />
                <Route path="/goals" element={<RequireAuth><GoalPlanning /></RequireAuth>} />
                <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
                <Route path="/success" element={<Success />} />
                <Route path="/upgrade" element={<Upgrade />} />
                <Route path="/wallet" element={<Wallet />} />
                <Route path="/rsvp/acknowledge" element={<RsvpAction />} />
                <Route path="/rsvp/complete" element={<RsvpAction />} />
                <Route path="/calendar/reminder" element={<CalendarDownload />} />
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<Dashboard />} />
                  <Route path="reminders" element={<AdminReminders />} />
                  <Route path="moderation" element={<Moderation />} />
                  <Route path="users" element={<UsersRoles />} />
                  <Route path="users/:userId" element={<UserDetail />} />
                  <Route path="email" element={<EmailSettings />} />
                  <Route path="templates" element={<Templates />} />
                  <Route path="logs" element={<Logs />} />
                  <Route path="guests" element={<GuestControls />} />
                  <Route path="integrations" element={<Integrations />} />
                  <Route path="feature-access" element={<FeatureAccess />} />
                  <Route path="ai-gateway" element={<AiGatewayAdmin />} />
                  <Route path="branding" element={<BrandingSettings />} />
                  <Route path="diagnostics" element={<Diagnostics />} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
            </ImpersonationProvider>
          </AuthProvider>
        </BrowserRouter>
      </BrandingProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
