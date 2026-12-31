"use client";

import { adminAuth } from "@/lib/admin-supabase";
import type { AdminRouteModuleId } from "@/shared/admin-modules";
import type { AdminModulePayload } from "./admin-review";

export class AdminApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "AdminApiClientError";
    this.status = status;
    this.code = code;
  }
}

async function accessToken(): Promise<string> {
  const { data: { session }, error } = await adminAuth().getSession();
  if (error || !session?.access_token) throw new AdminApiClientError(401, "admin_auth_required", "Your secure admin session is not available.");
  return session.access_token;
}

type AdminRequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: Record<string, unknown>;
  query?: Record<string, string | number | undefined>;
};

export async function adminApi<T = AdminModulePayload>(module: AdminRouteModuleId, options: AdminRequestOptions = {}): Promise<T> {
  const token = await accessToken();
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  const suffix = query.size ? `?${query.toString()}` : "";
  const response = await fetch(`/api/admin/${module}${suffix}`, {
    method: options.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    credentials: "same-origin",
    cache: "no-store",
  });
  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new AdminApiClientError(response.status, "invalid_response", "The admin service returned an unreadable response.");
  }
  const value = result && typeof result === "object" ? result as { error?: string; message?: string; code?: string; status?: string } : {};
  if (!response.ok || ((options.method ?? "GET") !== "GET" && value.status === "unavailable")) {
    throw new AdminApiClientError(response.status === 200 ? 503 : response.status, value.code ?? "admin_request_failed", value.error ?? value.message ?? "The admin request could not be completed.");
  }
  return result as T;
}

export async function downloadAdminCsv(module: AdminRouteModuleId, query: Record<string, string | number | undefined> = {}): Promise<Blob> {
  const token = await accessToken();
  const params = new URLSearchParams({ format: "csv" });
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const response = await fetch(`/api/admin/${module}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "text/csv" },
    credentials: "same-origin",
    cache: "no-store",
  });
  const contentType = response.headers.get("content-type") ?? "";
  if (!response.ok || !contentType.toLowerCase().includes("text/csv")) {
    let message = "The export could not be created.";
    try {
      const value = await response.json() as { error?: string; message?: string };
      if (value.error || value.message) message = value.error ?? value.message ?? message;
    } catch { /* keep the safe fallback */ }
    throw new AdminApiClientError(response.status === 200 ? 503 : response.status, "export_failed", message);
  }
  return response.blob();
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
