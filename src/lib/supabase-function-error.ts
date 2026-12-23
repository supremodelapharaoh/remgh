export class SupabaseFunctionRequestError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code = "edge_function_failed", status = 500) {
    super(message);
    this.name = "SupabaseFunctionRequestError";
    this.code = code;
    this.status = status;
  }
}

/**
 * Supabase FunctionsHttpError keeps the HTTP Response in error.context.
 * Read its JSON body so callers can show the actual safe, server-provided
 * reason instead of the generic "Edge Function returned a non-2xx status code".
 */
export async function getSupabaseFunctionError(
  error: unknown,
  fallbackMessage: string,
): Promise<SupabaseFunctionRequestError> {
  const candidate = error as {
    message?: string;
    context?: unknown;
  } | null;
  const context = candidate?.context;
  let status = 500;
  let payload: Record<string, unknown> = {};

  if (context instanceof Response) {
    status = context.status;
    try {
      const parsed = await context.clone().json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        payload = parsed as Record<string, unknown>;
      }
    } catch {
      // Some platform/proxy errors do not include a JSON response body.
    }
  }

  const serverMessage = typeof payload.error === "string"
    ? payload.error
    : typeof payload.message === "string"
      ? payload.message
      : "";
  const message = serverMessage || candidate?.message || fallbackMessage;
  const code = typeof payload.code === "string" ? payload.code : "edge_function_failed";

  return new SupabaseFunctionRequestError(message, code, status);
}
