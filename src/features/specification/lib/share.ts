import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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

export interface PaymentSummary {
  status: "unpaid" | "pending" | "paid";
  paidAt: string | null;
  method: "card" | "transfer" | null;
  amountRSD: number | null;
}

/** Javni pregled (bez prijave); `cardPayments` = naziv onlajn plaćanja ako je provajder podešen */
export async function fetchSharedSpec(token: string) {
  return (await api.get(`/api/public/spec/${encodeURIComponent(token)}`)).data as {
    snapshot: SpecDocument;
    expiresAt: string;
    payment?: PaymentSummary;
    cardPayments?: string | null;
  };
}

export async function fetchSharePayment(token: string) {
  return (await api.get(`/api/public/spec/${encodeURIComponent(token)}/payment`)).data.payment as PaymentSummary;
}

/** Onlajn plaćanje: adresa stranice provajdera na koju se ide */
export async function startCheckout(token: string) {
  return (await api.post(`/api/public/spec/${encodeURIComponent(token)}/checkout`)).data.redirectUrl as string;
}

/** Status uplate specifikacije (uprava) */
export function useSpecPayment(specId: string, enabled = true) {
  return useQuery({
    queryKey: ["spec-payment", specId],
    queryFn: async () => (await api.get(`/api/specification/${specId}/payment`)).data.payment as PaymentSummary,
    enabled: enabled && !!specId,
  });
}

/** Uprava označava uplatu prenosom ili je poništava */
export function useMarkSpecPayment(specId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { paid: boolean; amountRSD?: number }) => (await api.post(`/api/specification/${specId}/payment`, body)).data as { payment: PaymentSummary; message: string },
    onSuccess: (data) => qc.setQueryData(["spec-payment", specId], data.payment),
  });
}
