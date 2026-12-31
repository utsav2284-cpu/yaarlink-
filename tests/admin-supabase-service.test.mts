import test from "node:test";
import assert from "node:assert/strict";
import {
  decideMarketplace,
  getMarketplaceQueue,
  getAdminDirectory,
  getSecurityOverview,
  revokeAdminSession,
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
  assert.deepEqual(await getAdminDirectory(directory.context), directoryResult.data);
  assert.deepEqual(directory.calls[0]?.slice(0, 3), ["rpc", "admin", "admin_directory"]);

  const security = previewContext({ data: { sessions: [] }, error: null });
  assert.deepEqual(await getSecurityOverview(security.context), { sessions: [] });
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

  const session = previewContext({ data: null, error: null });
  await revokeAdminSession(session.context, "22222222-2222-4222-8222-222222222222", "synthetic");
  assert.deepEqual(session.calls[0], ["rpc", "admin", "admin_revoke_session", {
    p_session_id: "22222222-2222-4222-8222-222222222222", p_reason: "synthetic",
  }]);
});

test("missing Preview RPCs become explicit capability-specific unavailable errors", async () => {
  const missing = { code: "PGRST202", message: "Could not find the function in the schema cache" };
  const cases = [
    { code: "admin_rpc_not_connected", run: (context: AdminContext) => getAdminDirectory(context) },
    { code: "security_backend_not_connected", run: (context: AdminContext) => getSecurityOverview(context) },
    { code: "audit_rpc_not_connected", run: (context: AdminContext) => searchSupabaseAudit(context, { query: "", action: "", from: null, to: null, limit: 50, offset: 0 }) },
    { code: "role_writes_not_connected", run: (context: AdminContext) => setAdminRole(context, { userId: "11111111-1111-4111-8111-111111111111", role: "admin", action: "grant", reason: "" }) },
    { code: "session_revocation_not_connected", run: (context: AdminContext) => revokeAdminSession(context, "22222222-2222-4222-8222-222222222222", "") },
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

test("Production-only unsupported operations fail closed without calling a Preview RPC", async () => {
  let rpcCalls = 0;
  const context = {
    production: true,
    client: { schema: () => ({ rpc: async () => { rpcCalls += 1; return { data: null, error: null }; } }) },
  } as unknown as AdminContext;
  await expectAdminError(getSecurityOverview(context), 503, "security_backend_not_connected");
  await expectAdminError(searchSupabaseAudit(context, { query: "", action: "", from: null, to: null, limit: 50, offset: 0 }), 503, "audit_rpc_not_connected");
  await expectAdminError(setAdminRole(context, { userId: "11111111-1111-4111-8111-111111111111", role: "admin", action: "grant", reason: "" }), 503, "role_writes_not_connected");
  await expectAdminError(revokeAdminSession(context, "22222222-2222-4222-8222-222222222222", ""), 503, "session_revocation_not_connected");
  assert.equal(rpcCalls, 0);
});


function routedPreviewContext(responses: Record<string, RpcResult>) {
  const calls: unknown[][] = [];
  const context = {
    production: false,
    client: {
      schema: (schema: string) => ({
        rpc: async (name: string, args?: unknown) => {
          calls.push([schema, name, args]);
          return responses[`${schema}.${name}`] ?? { data: null, error: null };
        },
      }),
    },
  } as unknown as AdminContext;
  return { context, calls };
}

test("Preview marketplace queues fall back only to the isolated read-only sample RPC", async () => {
  const sampleRows = [{ id: "sample-creator", display_name: "Synthetic creator" }];
  const preview = routedPreviewContext({
    "admin.marketplace_review_queue": { error: { code: "P0001", message: "marketplace_not_connected" } },
    "admin.preview_sample_marketplace_queue": { data: sampleRows, error: null },
  });
  assert.deepEqual(await getMarketplaceQueue(preview.context, "creator"), {
    rows: sampleRows,
    source: "preview_sample",
    readOnly: true,
  });
  assert.deepEqual(preview.calls.map((call) => call.slice(0, 2)), [
    ["admin", "marketplace_review_queue"],
    ["admin", "preview_sample_marketplace_queue"],
  ]);

  const denied = routedPreviewContext({
    "admin.marketplace_review_queue": { error: { code: "42501", message: "not_authorized" } },
  });
  await expectAdminError(getMarketplaceQueue(denied.context, "creator"), 403, "admin_permission_denied");
  assert.equal(denied.calls.length, 1);

  const production = {
    production: true,
    client: {
      schema: (schema: string) => ({
        rpc: async (name: string) => {
          assert.equal(schema, "public");
          assert.equal(name, "production_admin_review_queue");
          return { error: { code: "P0001", message: "marketplace_not_connected" } };
        },
      }),
    },
  } as unknown as AdminContext;
  await expectAdminError(getMarketplaceQueue(production, "campaign"), 503, "marketplace_not_connected");
});

test("Preview sample IDs are blocked before the live marketplace decision RPC", async () => {
  const blocked = routedPreviewContext({
    "admin.guard_marketplace_review_target": { error: { code: "P0001", message: "preview_sample_read_only" } },
  });
  await expectAdminError(decideMarketplace(blocked.context, {
    kind: "creator",
    id: "11111111-1111-4111-8111-111111111111",
    action: "approve",
    reason: null,
  }), 409, "preview_sample_read_only");
  assert.deepEqual(blocked.calls.map((call) => call[1]), ["guard_marketplace_review_target"]);

  const allowed = routedPreviewContext({
    "admin.guard_marketplace_review_target": { data: null, error: null },
    "admin.marketplace_review_decision": { data: null, error: null },
  });
  await decideMarketplace(allowed.context, {
    kind: "creator",
    id: "22222222-2222-4222-8222-222222222222",
    action: "approve",
    reason: null,
  });
  assert.deepEqual(allowed.calls.map((call) => call[1]), [
    "guard_marketplace_review_target",
    "marketplace_review_decision",
  ]);
});
