import { useQuery } from "@tanstack/react-query";
import { api } from "@shared/api/api";
import { snapshotOf, type SpecDocument } from "./specDocument";

export interface SpecShareLink {
  id: string;
  url: string;
  expiresAt: string;
}

/** Link za pregled na mreži; isti dokument dobija isti link (server ga ponovo koristi) */
export async function createShareLink(specId: string, doc: SpecDocument): Promise<SpecShareLink> {
  const res = await api.post(`/api/specification/${specId}/share`, { snapshot: snapshotOf(doc) });
  return res.data.share as SpecShareLink;
}

export async function revokeShareLinks(specId: string): Promise<string> {
  return (await api.delete(`/api/specification/${specId}/shares`)).data.message as string;
}

export interface Recipient {
  email: string;
  name: string;
  role: string;
}

export function useRecipients(specId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["spec-recipients", specId],
    queryFn: async () => (await api.get(`/api/specification/${specId}/recipients`)).data as { recipients: Recipient[]; mailEnabled: boolean },
    enabled,
  });
}

export async function emailSpecification(specId: string, body: { to: string[]; message: string; pdf: string; fileName: string; shareId: string }) {
  return (await api.post(`/api/specification/${specId}/email`, body)).data as { sent: number; failed: string[]; message: string };
}

/** Javni pregled (bez prijave) */
export async function fetchSharedSpec(token: string) {
  return (await api.get(`/api/public/spec/${encodeURIComponent(token)}`)).data as { snapshot: SpecDocument; expiresAt: string };
}
