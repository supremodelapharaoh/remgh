import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle, ThumbsUp, Loader2, AlertCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export default function RsvpAction() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const rawAction = window.location.pathname.includes("complete") ? "completed" : "acknowledged";

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Invalid link — no token provided.");
      return;
    }

    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/recipient-action`;
    fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify({ token, action: rawAction }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setStatus("error");
          setMessage(data.error);
        } else {
          setStatus("success");
          setMessage(data.message);
        }
      })
      .catch((err) => {
        setStatus("error");
        setMessage(err.message || "Something went wrong");
      });
  }, [token, rawAction]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="max-w-md w-full">
        <CardContent className="flex flex-col items-center py-10 text-center">
          {status === "loading" && (
            <>
              <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
              <p className="text-muted-foreground">Processing your response...</p>
            </>
          )}
          {status === "success" && (
            <>
              {rawAction === "completed" ? (
                <CheckCircle className="h-14 w-14 text-green-500 mb-4" />
              ) : (
                <ThumbsUp className="h-14 w-14 text-primary mb-4" />
              )}
              <h2 className="text-xl font-semibold mb-2">
                {rawAction === "completed" ? "Completed!" : "Acknowledged!"}
              </h2>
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
