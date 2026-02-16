import { supabase } from "@/integrations/supabase/client";

export async function adminAction<T = any>(action: string, params: Record<string, any> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("admin-actions", {
    body: { action, ...params },
  });
  if (error) {
    // supabase-js wraps non-2xx with FunctionsHttpError; try to extract JSON body
    try {
      const ctx = (error as any).context;
      if (ctx && typeof ctx.json === "function") {
        const body = await ctx.json();
        throw new Error(body?.error || body?.details || error.message);
      }
    } catch (parseErr) {
      if (parseErr instanceof Error && parseErr.message !== error.message) throw parseErr;
    }
    throw new Error(error.message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}
