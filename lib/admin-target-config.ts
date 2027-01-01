import { ADMIN_PREVIEW_SUPABASE_URL, isAdminPreviewSupabaseUrl, requirePreviewSupabaseUrl } from "./admin-preview-config.ts";

const PRODUCTION_URL = "https://dqhxgwzjwzvpqiilteld.supabase.co";
const DEPLOYMENTS = new Set(["production", "preview", "development"]);

function exactProjectUrl(value: string | undefined, expected: string): boolean {
  return value === expected || value === `${expected}/`;
}

/**
 * Resolve the deployment selector without allowing a stale browser bundle and
 * a server runtime to choose different Supabase tenants. Hosted selectors must
 * be present on both sides; local development may omit the server selector.
 */
export function resolveAdminDeploymentEnvironment(
  serverEnvironment: string | undefined,
  publicEnvironment: string | undefined,
): string | undefined {
  const server = serverEnvironment?.trim();
  const browser = publicEnvironment?.trim();
  if (server && !DEPLOYMENTS.has(server)) throw new Error("Admin deployment environment is not recognized.");
  if (browser && !DEPLOYMENTS.has(browser)) throw new Error("Admin browser deployment environment is not recognized.");
  if (server && browser && server !== browser) {
    throw new Error("Admin browser and API environments do not match.");
  }
  const selected = server ?? browser;
  if ((selected === "production" || selected === "preview") && (!server || !browser)) {
    throw new Error("Admin browser and API environment selectors are both required.");
  }
  return selected;
}

/**
 * Validate the selector used by the admin client in this deployment. The
 * ordinary app Supabase URL and the dedicated Production admin URL are
 * intentionally separate in a split-project Production configuration; an
 * inactive variable must not invalidate the active admin target.
 */
export function assertAdminSupabaseProjectConsistency(
  env: Record<string, string | undefined>,
  deployment: string | undefined,
): void {
  const environment = deployment?.trim();
  if (!environment || !DEPLOYMENTS.has(environment)) throw new Error("Admin deployment environment is not recognized.");
  if (environment === "development") return;
  const production = environment === "production";
  const name = production ? "NEXT_PUBLIC_YAARLINK_ADMIN_SUPABASE_URL" : "NEXT_PUBLIC_SUPABASE_URL";
  const expected = production ? PRODUCTION_URL : ADMIN_PREVIEW_SUPABASE_URL;
  const configured = env[name];
  if (configured?.trim() && !exactProjectUrl(configured, expected)) {
    throw new Error("Admin Supabase project selector does not match the deployment environment.");
  }
}

/** Only the actual Production deployment can select Production admin Auth. */
export function requireAdminSupabaseTarget(deployment: string | undefined, configured: string | undefined): { url: string; production: boolean } {
  const environment = deployment?.trim();
  if (!environment) throw new Error("Admin deployment environment is not configured.");
  if (environment === "production") {
    if (!exactProjectUrl(configured, PRODUCTION_URL)) {
      throw new Error("Production admin authentication is not configured for the Production project.");
    }
    return { url: PRODUCTION_URL, production: true };
  }
  if (environment !== "preview" && environment !== "development") {
    throw new Error("Admin deployment environment is not recognized.");
  }
  return { url: requirePreviewSupabaseUrl(configured), production: false };
}

// Keep the Preview URL validator available to callers that need to check a
// configured value without selecting a client.
export { isAdminPreviewSupabaseUrl };
