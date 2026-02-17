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
    const body = await response.json().catch(() => ({}));
    throw new Error(body?.error || body?.details || `Request failed with status ${response.status}`);
  }

  const data = await response.json();
  if (data?.error) throw new Error(data.error);
  return data as T;
}
