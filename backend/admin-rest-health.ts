export type AdminRestProbeState =
  | "ok"
  | "schema_not_exposed"
  | "rpc_unavailable"
  | "authorization_denied"
  | "authentication_failed"
  | "transport_unavailable"
  | "invalid_response"
  | "unknown";

export type AdminRestProbeHealth = {
  ok: boolean;
  state: AdminRestProbeState;
  schema: "exposed" | "not_exposed" | "unknown";
  rpc: "available" | "unavailable" | "unknown";
  authorization: "allowed" | "denied" | "unknown";
  error: string | null;
  errorCode: string | null;
};

export type AdminRestProbeResult = {
  data?: unknown;
  error?: unknown;
};

function errorRecord(error: unknown): Record<string, unknown> {
  return error && typeof error === "object" ? error as Record<string, unknown> : {};
}

function errorCode(error: unknown): string {
  const code = errorRecord(error).code;
  return typeof code === "string" ? code : "";
}

function errorMessage(error: unknown): string {
  const record = errorRecord(error);
  if (typeof record.message === "string") return record.message;
  return typeof error === "string" ? error : "";
}

function errorStatus(error: unknown): number | null {
  const record = errorRecord(error);
  const value = record.status ?? record.statusCode;
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function errorCauseCode(error: unknown): string {
  const cause = errorRecord(error).cause;
  const code = errorRecord(cause).code;
  return typeof code === "string" ? code : "";
}

const MESSAGES: Record<AdminRestProbeState, string> = {
  ok: "",
  schema_not_exposed: "The admin schema is not exposed by PostgREST.",
  rpc_unavailable: "The required admin RPC is unavailable or its schema cache is stale.",
  authorization_denied: "The admin RPC denied the current session or role.",
  authentication_failed: "The Supabase session could not be authenticated.",
  transport_unavailable: "The Supabase REST endpoint could not be reached.",
  invalid_response: "The admin RPC returned an invalid response.",
  unknown: "The admin RPC health state could not be determined.",
};

function knownErrorCode(error: unknown): string | null {
  for (const code of [errorCode(error), errorCauseCode(error)]) {
    if (/^(?:PGRST[0-9]{3}|42[0-9]{3}|P0[0-9]{3}|P[0-9]{5})$/.test(code)) return code;
  }
  return null;
}

/**
 * Classify the actual result of admin.has_permission, not REST health metadata.
 * A false boolean is a completed authorization check with a denied result; an
 * absent function is not an authorization denial. No raw database message is
 * returned to the browser.
 */
export function classifyAdminRestProbe(result: AdminRestProbeResult): AdminRestProbeHealth {
  const error = result.error;
  const code = errorCode(error);
  const message = errorMessage(error);
  const status = errorStatus(error);
  let state: AdminRestProbeState;

  if (!error) {
    if (result.data === true) state = "ok";
    else if (result.data === false) state = "authorization_denied";
    else state = "invalid_response";
  } else if (code === "PGRST106" || /schema must be one of|schema .*not exposed|not exposed to the API/i.test(message)) {
    state = "schema_not_exposed";
  } else if (["PGRST202", "PGRST203", "PGRST002"].includes(code)
    || /could not find the (?:function|table)|schema cache|overloaded function/i.test(message)) {
    state = "rpc_unavailable";
  } else if (["PGRST301", "PGRST302", "PGRST303"].includes(code) || status === 401) {
    state = "authentication_failed";
  } else if (code === "42501" || status === 403
    || /permission denied|insufficient privilege|not_authorized|row.level security/i.test(message)) {
    state = "authorization_denied";
  } else if (/fetch failed|ECONNRESET|ENOTFOUND|ETIMEDOUT|network socket|socket disconnected/i.test(`${message} ${errorCauseCode(error)}`)) {
    state = "transport_unavailable";
  } else if (code === "PGRST002" || status === 503) {
    state = "rpc_unavailable";
  } else {
    state = "unknown";
  }

  const schema = state === "ok" || state === "rpc_unavailable" || state === "authorization_denied"
    ? "exposed"
    : state === "schema_not_exposed" ? "not_exposed" : "unknown";
  const rpc = state === "ok" || state === "authorization_denied"
    ? "available"
    : state === "rpc_unavailable" ? "unavailable" : "unknown";
  const authorization = state === "ok"
    ? "allowed"
    : state === "authorization_denied" || state === "authentication_failed" ? "denied" : "unknown";
  return {
    ok: state === "ok",
    state,
    schema,
    rpc,
    authorization,
    error: state === "ok" ? null : MESSAGES[state],
    errorCode: knownErrorCode(error),
  };
}
