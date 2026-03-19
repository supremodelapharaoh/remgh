import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Calendar, Loader2, AlertCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export default function CalendarDownload() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Invalid link — no token provided.");
      return;
    }

    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/calendar-download?token=${encodeURIComponent(token)}`;

    fetch(url, {
      headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
    })
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({ error: "Something went wrong" }));
          throw new Error(data.error || "Failed to download calendar file");
        }
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = "reminder.ics";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(blobUrl);
        setStatus("success");
        setMessage("Calendar file downloaded. Open it to add the reminder to your calendar.");
      })
      .catch((err) => {
        setStatus("error");
        setMessage(err.message || "Something went wrong");
      });
  }, [token]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="max-w-md w-full">
        <CardContent className="flex flex-col items-center py-10 text-center">
          {status === "loading" && (
            <>
              <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
              <p className="text-muted-foreground">Preparing calendar file...</p>
            </>
          )}
          {status === "success" && (
            <>
              <Calendar className="h-14 w-14 text-primary mb-4" />
              <h2 className="text-xl font-semibold mb-2">Calendar Event Ready</h2>
              <p className="text-muted-foreground">{message}</p>
            </>
          )}
          {status === "error" && (
            <>
              <AlertCircle className="h-14 w-14 text-destructive mb-4" />
              <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
              <p className="text-muted-foreground">{message}</p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
