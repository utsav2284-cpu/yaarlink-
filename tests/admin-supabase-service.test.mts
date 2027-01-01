import test from "node:test";
import assert from "node:assert/strict";
import {
  getAdminDirectory,
  getMarketplaceQueue,
  getSecurityOverview,
  searchSupabaseAudit,
  setAdminRole,
} from "../backend/admin-supabase-service.ts";
import { AdminApiError, type AdminContext } from "../backend/admin-api.ts";

type RpcResult = { data?: unknown; error?: unknown };

function previewContext(result: RpcResult) {
  const calls: unknown[][] = [];
  const context = {
    production: false,
    client: {
      schema: (schema: string) => ({
        rpc: async (name: string, args?: unknown) => {
          calls.push(["rpc", schema, name, args]);
          return result;
        },
      }),
    },
  } as unknown as AdminContext;
  return { context, calls };
}

async function expectAdminError(promise: Promise<unknown>, status: number, code: string) {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof AdminApiError);
    assert.equal(error.status, status);
    assert.equal(error.code, code);
    return true;
  });
}

test("Preview service methods call the schema-qualified RPCs with the route arguments", async () => {
  const directoryResult = { data: { profiles: [], roles: [], assignments: [], invitations: [] }, error: null };
  const directory = previewContext(directoryResult);
  assert.deepEqual(await getAdminDirectory(directory.context), { ...directoryResult.data, invitations_supported: false, role_writes_supported: false });
  assert.deepEqual(directory.calls[0]?.slice(0, 3), ["rpc", "admin", "admin_directory"]);

  const securityData = {
    profile: { status: "active", display_name: "Synthetic Admin", access_token: "must-not-leak" },
    mfa: { has_verified_totp: false, totp_factor_count: 1, totp_verified_factor_count: 0, secret: "must-not-leak" },
    authentication: { aal: "aal2", session_registered: true, active_admin: true, verified_totp: false, refresh_token: "must-not-leak" },
    sessions: [], events: [], alerts: [], session_revocation_supported: true,
  };
  const security = previewContext({ data: securityData, error: null });
  assert.deepEqual(await getSecurityOverview(security.context), {
    profile: { status: "active", display_name: "Synthetic Admin" },
    mfa: { has_verified_totp: false, totp_factor_count: 1, totp_verified_factor_count: 0 },
    authentication: { aal: "aal2", session_registered: true, active_admin: true, verified_totp: false },
    sessions: [], events: [], alerts: [], read_only: true, session_revocation_supported: false,
  });
  assert.deepEqual(security.calls[0]?.slice(0, 3), ["rpc", "admin", "admin_security_overview"]);

  const audit = previewContext({ data: { rows: [], total: 0 }, error: null });
  const auditInput = { query: "report", action: "", from: null, to: null, limit: 25, offset: 50 };
  assert.deepEqual(await searchSupabaseAudit(audit.context, auditInput), { rows: [], total: 0 });
  assert.deepEqual(audit.calls[0], ["rpc", "admin", "admin_audit_search", {
    p_query: "report", p_action: "", p_from: null, p_to: null, p_limit: 25, p_offset: 50,
  }]);

  const role = previewContext({ data: null, error: null });
  await setAdminRole(role.context, { userId: "11111111-1111-4111-8111-111111111111", role: "admin", action: "grant", reason: "" });
  assert.deepEqual(role.calls[0], ["rpc", "admin", "admin_set_role", {
    p_user_id: "11111111-1111-4111-8111-111111111111", p_role_key: "admin", p_action: "grant", p_reason: null,
  }]);
});

test("missing Preview RPCs become explicit capability-specific unavailable errors", async () => {
  const missing = { code: "PGRST202", message: "Could not find the function in the schema cache" };
  const cases = [
    { code: "admin_rpc_not_connected", run: (context: AdminContext) => getAdminDirectory(context) },
    { code: "security_backend_not_connected", run: (context: AdminContext) => getSecurityOverview(context) },
    { code: "audit_rpc_not_connected", run: (context: AdminContext) => searchSupabaseAudit(context, { query: "", action: "", from: null, to: null, limit: 50, offset: 0 }) },
    { code: "role_writes_not_connected", run: (context: AdminContext) => setAdminRole(context, { userId: "11111111-1111-4111-8111-111111111111", role: "admin", action: "grant", reason: "" }) },
  ];
  for (const item of cases) {
    const { context } = previewContext({ error: missing });
    await expectAdminError(item.run(context), 503, item.code);
  }
});

test("authorization and unexpected RPC failures do not get mislabeled as missing capabilities", async () => {
  const denied = previewContext({ error: { code: "42501", message: "not_authorized" } });
  await expectAdminError(getSecurityOverview(denied.context), 403, "admin_permission_denied");

  const failed = previewContext({ error: { code: "P0001", message: "sensitive database detail" } });
  await assert.rejects(getAdminDirectory(failed.context), (error: unknown) => {
    assert.ok(error instanceof AdminApiError);
    assert.equal(error.status, 502);
    assert.equal(error.code, "admin_directory_failed");
    assert.doesNotMatch(error.publicMessage, /sensitive database detail/);
    return true;
  });
});

test("invalid Security responses fail explicitly instead of becoming empty success data", async () => {
  const { context } = previewContext({ data: { sessions: [] }, error: null });
  await expectAdminError(getSecurityOverview(context), 502, "security_overview_failed");
});

test("Production-only unsupported operations fail closed without calling a Preview RPC", async () => {
  let rpcCalls = 0;
  const context = {
    production: true,
    client: { schema: () => ({ rpc: async () => { rpcCalls += 1; return { data: null, error: null }; } }) },
  } as unknown as AdminContext;
  await expectAdminError(getSecurityOverview(context), 503, "security_backend_not_connected");
  await expectAdminError(searchSupabaseAudit(context, { query: "", action: "", from: null, to: null, limit: 50, offset: 0 }), 503, "audit_rpc_not_connected");
  await expectAdminError(setAdminRole(context, { userId: "11111111-1111-4111-8111-111111111111", role: "admin", action: "grant", reason: "" }), 503, "role_writes_not_connected");
  assert.equal(rpcCalls, 0);
});

test("Preview queue responses are allowlisted and malformed success is not an empty queue", async () => {
  const { context, calls } = previewContext({ data: [{ id: "creator-1", display_name: "Real Creator", status: "pending", access_token: "must-not-leak" }], error: null });
  assert.deepEqual(await getMarketplaceQueue(context, "creator"), [{ id: "creator-1", display_name: "Real Creator", status: "pending" }]);
  assert.deepEqual(calls[0]?.slice(0, 3), ["rpc", "admin", "marketplace_review_queue"]);

  const malformed = previewContext({ data: { rows: [] }, error: null });
  await expectAdminError(getMarketplaceQueue(malformed.context, "creator"), 502, "marketplace_queue_failed");
});

test("schema exposure failures and malformed audit responses remain explicit errors", async () => {
  const exposure = previewContext({ error: { code: "PGRST106", message: "The schema must be one of the following: public" } });
  await expectAdminError(getAdminDirectory(exposure.context), 503, "admin_rpc_not_connected");

  const malformedAudit = previewContext({ data: {}, error: null });
  await expectAdminError(searchSupabaseAudit(malformedAudit.context, { query: "", action: "", from: null, to: null, limit: 50, offset: 0 }), 502, "audit_search_failed");
});

test("directory capability flags distinguish authorized empty sections from denied sections", async () => {
  const { context } = previewContext({ data: {
    profiles: [], roles: [], assignments: [], invitations: [],
    profiles_supported: true, roles_supported: false, assignments_supported: false,
    invitations_supported: false, role_writes_supported: false,
  }, error: null });
  const result = await getAdminDirectory(context);
  assert.equal(result.profiles_supported, true);
  assert.equal(result.roles_supported, false);
  assert.equal(result.assignments_supported, false);
  assert.deepEqual(result.profiles, []);
});
