import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
function loadAdminSupabase(): typeof import("../lib/admin-supabase.ts") {
  const path = require.resolve("../lib/admin-supabase.ts");
  delete require.cache[path];
  return require(path) as typeof import("../lib/admin-supabase.ts");
}

const PREVIEW = "https://qwngmsedyepghskoagaj.supabase.co";
const PRODUCTION = "https://dqhxgwzjwzvpqiilteld.supabase.co";
const ENV_NAMES = [
  "NEXT_PUBLIC_VERCEL_ENV",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_YAARLINK_ADMIN_SUPABASE_URL",
  "NEXT_PUBLIC_YAARLINK_ADMIN_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_YAARLINK_LOCAL_ADMIN",
] as const;

function configure(values: Record<string, string | undefined>): () => void {
  const previous = new Map<string, string | undefined>();
  for (const name of ENV_NAMES) {
    previous.set(name, process.env[name]);
    const value = values[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  return () => {
    for (const name of ENV_NAMES) {
      const value = previous.get(name);
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  };
}

test("admin Supabase clients pin the active project and fail closed on wrong or missing URLs", async () => {
  const restore = configure({
    NEXT_PUBLIC_VERCEL_ENV: "preview",
    NEXT_PUBLIC_SUPABASE_URL: PREVIEW,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_preview_synthetic",
    // This inactive split-production variable must not affect Preview.
    NEXT_PUBLIC_YAARLINK_ADMIN_SUPABASE_URL: PRODUCTION,
    NEXT_PUBLIC_YAARLINK_ADMIN_PUBLISHABLE_KEY: "sb_publishable_production_synthetic",
    NEXT_PUBLIC_YAARLINK_LOCAL_ADMIN: undefined,
  });
  try {
    const previewModule = loadAdminSupabase();
    const preview = previewModule.adminSupabase();
    assert.equal(preview.supabaseUrl, PREVIEW);
    assert.equal((preview as unknown as { rest: { schemaName: string } }).rest.schemaName, "admin", "Preview defaults to mediated admin RPCs, not synthetic preview tables");
    assert.equal(previewModule.adminSupabase(), preview, "the same target reuses its client");

    process.env.NEXT_PUBLIC_VERCEL_ENV = "production";
    process.env.NEXT_PUBLIC_SUPABASE_URL = PREVIEW;
    process.env.NEXT_PUBLIC_YAARLINK_ADMIN_SUPABASE_URL = PRODUCTION;
    const production = previewModule.adminSupabase();
    assert.notEqual(production, preview, "a target change cannot reuse the old client");
    assert.equal(production.supabaseUrl, PRODUCTION, "Production admin uses its dedicated URL despite the ordinary Preview app URL");
    assert.equal((production as unknown as { rest: { schemaName: string } }).rest.schemaName, "public");

    process.env.NEXT_PUBLIC_VERCEL_ENV = "preview";
    process.env.NEXT_PUBLIC_SUPABASE_URL = PRODUCTION;
    assert.throws(() => previewModule.adminSupabase(), /does not match/);

    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    assert.throws(() => previewModule.adminSupabase(), /configured explicitly/);
  } finally {
    restore();
  }
});
