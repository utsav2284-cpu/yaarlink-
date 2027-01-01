// This admin client is restricted to the dedicated Preview project. Never
// silently use the shared application URL when it points elsewhere.
export const ADMIN_PREVIEW_SUPABASE_URL = "https://qwngmsedyepghskoagaj.supabase.co";

export function isAdminPreviewSupabaseUrl(configured: string | undefined): boolean {
  return configured === ADMIN_PREVIEW_SUPABASE_URL || configured === `${ADMIN_PREVIEW_SUPABASE_URL}/`;
}

export function requirePreviewSupabaseUrl(configured: string | undefined): string {
  // Missing configuration is not proof of a safe target. Hosted deployments
  // must explicitly name the dedicated Preview project; local loopback uses
  // the separate, explicitly gated admin-local configuration instead.
  if (!isAdminPreviewSupabaseUrl(configured)) {
    throw new Error("Admin Preview must be configured explicitly for the dedicated Preview project.");
  }
  return ADMIN_PREVIEW_SUPABASE_URL;
}
