import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { assertAdminSupabaseProjectConsistency, requireAdminSupabaseTarget } from "./admin-target-config";
import { isLocalAdminTarget } from "./admin-local-config";

// Production and Preview use their own pinned identity projects. The public
// key is not authorization: privileged operations still require database RPC
// checks. Missing Production setup fails closed. Keep direct NEXT_PUBLIC_*
// references inside this function so Next.js can inline them in browser builds,
// while reading the current selector on each call for cache consistency.
function currentAdminConfig() {
  const deployment = process.env.NEXT_PUBLIC_VERCEL_ENV?.trim();
  const production = deployment === "production";
  return {
    deployment,
    production,
    // Production uses separately named, non-secret public identifiers so a
    // different integration cannot silently point the admin client at another DB.
    configuredUrl: production ? process.env.NEXT_PUBLIC_YAARLINK_ADMIN_SUPABASE_URL : process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: (production ? process.env.NEXT_PUBLIC_YAARLINK_ADMIN_PUBLISHABLE_KEY : process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ?? "",
  };
}

type CachedAdminClient = {
  cacheKey: string;
  client: SupabaseClient<any, any, any>;
};
let cachedAdminClient: CachedAdminClient | null = null;
export function adminSupabase(): SupabaseClient<any, any, any> {
  const { deployment, configuredUrl, publishableKey } = currentAdminConfig();
  const local = isLocalAdminTarget(process.env.NEXT_PUBLIC_YAARLINK_LOCAL_ADMIN, process.env.NODE_ENV, deployment, typeof window === "undefined" ? undefined : window.location.origin);
  if (!local) assertAdminSupabaseProjectConsistency(process.env, deployment);
  const { url, production } = local ? { url: "http://127.0.0.1:54321", production: false } : requireAdminSupabaseTarget(deployment, configuredUrl);
  if (!publishableKey) throw new Error("Admin authentication is not configured (missing publishable key).");
  // Never reuse a client created for another project or authentication mode.
  // The key is public configuration, not a credential; it only binds the cache
  // entry to the exact client configuration.
  const cacheKey = JSON.stringify([url, production, publishableKey, local]);
  if (!cachedAdminClient || cachedAdminClient.cacheKey !== cacheKey) {
    cachedAdminClient = {
      cacheKey,
      // Preview browser calls use the mediated admin API. The synthetic
      // preview schema is deliberately not a default or data source.
      client: createClient(url, publishableKey, { db: { schema: production ? "public" : "admin" }, auth: { detectSessionInUrl: false, ...(local ? { flowType: "pkce" as const } : {}) } }),
    };
  }
  return cachedAdminClient.client;
}
export function adminAuth() {
  return adminSupabase().auth;
}

// Production exposes only narrow public RPC wrappers; Preview uses its existing
// admin schema. The selected project was already pinned by adminSupabase().
const RPCS = {
  register_my_session: "production_admin_register_session",
  validate_first_owner_invitation: "production_admin_validate_invitation",
  claim_invited_first_owner: "production_admin_claim_owner",
  marketplace_review_queue: "production_admin_review_queue",
  marketplace_review_decision: "production_admin_review_decision",
  agency_accept_invitation: "production_admin_agency_accept_invitation",
} as const;
export function adminRpc(name: keyof typeof RPCS, args?: Record<string, unknown>) {
  const { production } = currentAdminConfig();
  return adminSupabase().schema(production ? "public" : "admin").rpc(production ? RPCS[name] : name, args);
}
