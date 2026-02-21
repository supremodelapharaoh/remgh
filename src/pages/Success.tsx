import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle2, Plus, List, Clock } from "lucide-react";
import { format } from "date-fns";

export default function Success() {
  const navigate = useNavigate();
  const location = useLocation();
  const { title, scheduledDate, pendingApproval, successMessage } = (location.state as {
    title?: string; scheduledDate?: string; pendingApproval?: boolean; successMessage?: string;
  }) ?? {};

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md shadow-lg text-center">
        <CardContent className="pt-10 pb-8 space-y-6">
          <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${pendingApproval ? "bg-yellow-100 dark:bg-yellow-900/30" : "bg-emerald-100 dark:bg-emerald-900/30"}`}>
            {pendingApproval
              ? <Clock className="h-10 w-10 text-yellow-600 dark:text-yellow-400" />
              : <CheckCircle2 className="h-10 w-10 text-emerald-600 dark:text-emerald-400" />
            }
          </div>
          <div>
            <h1 className="text-2xl font-bold mb-2">
              {pendingApproval ? "Submitted for Approval" : "Reminder Scheduled!"}
            </h1>
            {title && <p className="text-muted-foreground font-medium">{title}</p>}
            {scheduledDate && (
              <p className="text-sm text-muted-foreground mt-1">
                {format(new Date(scheduledDate), "PPP 'at' p")}
              </p>
            )}
            {successMessage && (
              <p className="text-sm text-muted-foreground mt-3 bg-muted/50 rounded-md px-3 py-2">
                {successMessage}
              </p>
            )}
          </div>
          <div className="flex gap-3 justify-center pt-2">
            <Button onClick={() => navigate("/")}>
              <Plus className="mr-2 h-4 w-4" /> Create Another
            </Button>
            <Button variant="outline" onClick={() => navigate("/reminders")}>
              <List className="mr-2 h-4 w-4" /> View Reminders
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
