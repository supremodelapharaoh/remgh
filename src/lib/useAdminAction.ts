import { supabase } from "@/integrations/supabase/client";

export async function adminAction<T = any>(action: string, params: Record<string, any> = {}): Promise<T> {
  const { data: sessionData } = await supabase.auth.getSession();
  const session = sessionData?.session;

  if (!session) {
    // No session — redirect to auth page
    window.location.href = "/auth";
    throw new Error("Not authenticated – redirecting to login");
  }

  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-actions`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({ action, ...params }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    console.error(`admin-actions [${response.status}]:`, text);
    // Try to parse as JSON for structured error, fall back to raw text
    try {
      const body = JSON.parse(text);
      throw new Error(body?.error || body?.details || text || `Request failed (${response.status})`);
    } catch (e) {
      if (e instanceof SyntaxError) {
        throw new Error(text || `Request failed with status ${response.status}`);
      }
      throw e;
    }
  }

  const data = await response.json();
  if (data?.error) throw new Error(data.error);
  return data as T;
}
