import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface TestResult {
  method: "invoke" | "fetch";
  status: number | string;
  rawText: string;
  json: any | null;
  error?: string;
}

interface ActionResults {
  label: string;
  invoke: TestResult | null;
  fetch: TestResult | null;
  loading: boolean;
}

export default function Diagnostics() {
  const [session, setSession] = useState<any>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [results, setResults] = useState<Record<string, ActionResults>>({
    dashboard: { label: "Dashboard Stats", invoke: null, fetch: null, loading: false },
    users: { label: "Users List", invoke: null, fetch: null, loading: false },
    logs: { label: "Logs", invoke: null, fetch: null, loading: false },
  });

  const checkSession = async () => {
    const { data } = await supabase.auth.getSession();
    setSession(data?.session ?? null);
    setSessionChecked(true);
    console.log("Session check:", {
      exists: !!data?.session,
      email: data?.session?.user?.email,
      userId: data?.session?.user?.id,
      tokenPresent: !!data?.session?.access_token,
    });
  };

  const actionMap: Record<string, { action: string }> = {
    dashboard: { action: "dashboard_stats" },
    users: { action: "list_users" },
    logs: { action: "get_audit_logs" },
  };

  const runTest = async (key: string) => {
    setResults((prev) => ({ ...prev, [key]: { ...prev[key], invoke: null, fetch: null, loading: true } }));

    const { data: sd } = await supabase.auth.getSession();
    const s = sd?.session;
    const body = { action: actionMap[key].action };

    // A) supabase.functions.invoke
    let invokeResult: TestResult;
    try {
      const { data, error } = await supabase.functions.invoke("admin-actions", { body });
      if (error) {
        const ctx = (error as any).context;
        let rawText = error.message;
        let status: number | string = "error";
        if (ctx && typeof ctx.text === "function") {
          rawText = await ctx.text().catch(() => error.message);
          status = ctx.status ?? "error";
        }
        invokeResult = { method: "invoke", status, rawText, json: tryParse(rawText) };
      } else {
        const rawText = JSON.stringify(data);
        invokeResult = { method: "invoke", status: 200, rawText, json: data };
      }
    } catch (e: any) {
      invokeResult = { method: "invoke", status: "exception", rawText: e.message, json: null, error: e.message };
    }
    console.log(`[Diagnostics] ${key} invoke:`, invokeResult);

    // B) fetch
    let fetchResult: TestResult;
    try {
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-actions`;
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      };
      if (s?.access_token) headers["Authorization"] = `Bearer ${s.access_token}`;
      const resp = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
      const rawText = await resp.text();
      fetchResult = { method: "fetch", status: resp.status, rawText, json: tryParse(rawText) };
    } catch (e: any) {
      fetchResult = { method: "fetch", status: "exception", rawText: e.message, json: null, error: e.message };
    }
    console.log(`[Diagnostics] ${key} fetch:`, fetchResult);

    setResults((prev) => ({
      ...prev,
      [key]: { ...prev[key], invoke: invokeResult, fetch: fetchResult, loading: false },
    }));
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Admin Diagnostics</h1>

      {/* Session Info */}
      <Card>
        <CardHeader><CardTitle className="text-base">Session Info</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <Button size="sm" onClick={checkSession}>Check Session</Button>
          {sessionChecked && (
            <div className="font-mono text-xs space-y-1 mt-2">
              <div>Session exists: <Badge variant={session ? "default" : "destructive"}>{String(!!session)}</Badge></div>
              <div>Email: {session?.user?.email ?? "—"}</div>
              <div>User ID: {session?.user?.id ?? "—"}</div>
              <div>Access token present: <Badge variant={session?.access_token ? "default" : "destructive"}>{String(!!session?.access_token)}</Badge></div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Test Buttons */}
      {Object.entries(results).map(([key, r]) => (
        <Card key={key}>
          <CardHeader><CardTitle className="text-base">{r.label}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Button size="sm" onClick={() => runTest(key)} disabled={r.loading}>
              {r.loading ? "Testing…" : `Test ${r.label}`}
            </Button>
            {r.invoke && <ResultBlock title="A) supabase.functions.invoke" result={r.invoke} />}
            {r.fetch && <ResultBlock title="B) fetch with Bearer token" result={r.fetch} />}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function ResultBlock({ title, result }: { title: string; result: TestResult }) {
  return (
    <div className="border rounded p-3 space-y-1">
      <p className="font-semibold text-sm">{title}</p>
      <p className="text-xs">Status: <Badge variant={result.status === 200 ? "default" : "destructive"}>{String(result.status)}</Badge></p>
      <details>
        <summary className="text-xs cursor-pointer text-muted-foreground">Raw response</summary>
        <pre className="text-xs bg-muted p-2 rounded mt-1 overflow-auto max-h-48 whitespace-pre-wrap">{result.rawText}</pre>
      </details>
      {result.json && (
        <details open>
          <summary className="text-xs cursor-pointer text-muted-foreground">Parsed JSON</summary>
          <pre className="text-xs bg-muted p-2 rounded mt-1 overflow-auto max-h-48 whitespace-pre-wrap">{JSON.stringify(result.json, null, 2)}</pre>
        </details>
      )}
    </div>
  );
}

function tryParse(text: string) {
  try { return JSON.parse(text); } catch { return null; }
}
