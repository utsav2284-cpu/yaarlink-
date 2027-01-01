import assert from "node:assert/strict";
import test from "node:test";
import { adminPermissionRpcTarget } from "../backend/admin-permission-target.ts";

test("Production permission checks use the narrow public RPC wrapper", () => {
  assert.deepEqual(adminPermissionRpcTarget(true), {
    schema: "public",
    functionName: "production_admin_has_permission",
  });
});

test("Preview permission checks stay on the isolated admin schema", () => {
  assert.deepEqual(adminPermissionRpcTarget(false), {
    schema: "admin",
    functionName: "has_permission",
  });
});
