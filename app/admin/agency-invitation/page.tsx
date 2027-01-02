import type { Metadata } from "next";
import { AgencyInvitationAcceptance } from "@/frontend/components/admin/agency-invitation-acceptance";

export const metadata: Metadata = {
  title: "Accept agency invitation · YaarLink Admin",
  robots: { index: false, follow: false, nocache: true },
};

type PageProps = {
  searchParams: Promise<{ id?: string | string[] }>;
};

export default async function AgencyInvitationPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const invitationId = Array.isArray(params.id) ? params.id[0] ?? "" : params.id ?? "";
  return <AgencyInvitationAcceptance invitationId={invitationId} />;
}
