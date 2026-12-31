export type VerifiedAdminIdentity = {
  readonly sub: string;
  readonly session_id: string;
  readonly aal: "aal1" | "aal2";
  readonly amr: readonly { readonly method: "totp"; readonly timestamp: number }[];
};

type AuthVerifier = (token: string) => Promise<unknown>;

export function verifyIdentityWithAuth(token: string, getUser: AuthVerifier, now?: number): Promise<VerifiedAdminIdentity>;
export function verifyProductionIdentityWithAuth(token: string, getUser: AuthVerifier, now?: number): Promise<VerifiedAdminIdentity>;
export function verifyProductionIdentity(token: string, publishableKey: string): Promise<VerifiedAdminIdentity>;
export function verifyPreviewIdentity(token: string, publishableKey: string): Promise<VerifiedAdminIdentity>;
