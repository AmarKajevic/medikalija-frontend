import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/api/api";
import { playNotificationSound } from "./sound";

export interface AppNotification {
  _id: string;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  /** Korisnik na koga se odnosi (klik otvara njegov profil) */
  patientId?: string | null;
}

const KEY = ["notifications"];

export const useNotifications = () =>
  useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<AppNotification[]> => {
      const { data } = await api.get("/api/notifications");
      const list: AppNotification[] = data.notifications ?? [];
      // Najnovija prva (kao na društvenim mrežama); nepročitana su istaknuta bojom
      return [...list].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    },
    // Novo obaveštenje se vidi u roku od pola minuta, i čim se vratite na karticu
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

export const useMarkAllNotificationsRead = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.put("/api/notifications/read-all", {}),
    onSuccess: () => {
      qc.setQueryData<AppNotification[]>(KEY, (old) => old?.map((n) => ({ ...n, isRead: true })));
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
  });
};

export const useMarkNotificationRead = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.put(`/api/notifications/${id}/read`, {}),
    // Odmah pročitano (bez čekanja servera), kao na društvenim mrežama
    onMutate: (id) => qc.setQueryData<AppNotification[]>(KEY, (old) => old?.map((n) => (n._id === id ? { ...n, isRead: true } : n))),
    onSettled: () => qc.invalidateQueries({ queryKey: ["dashboard-stats"] }),
  });
};

/**
 * Novo obaveštenje (stiglo posle otvaranja aplikacije): zvučni signal i poziv `onNew`.
 * Ono što je već bilo pri prvom učitavanju ne zvoni. Broj nepročitanih ide i u naslov kartice.
 */
export function useNotificationAlerts(notifications: AppNotification[] | undefined, onNew?: (n: AppNotification) => void) {
  const seen = useRef<Set<string> | null>(null);
  const onNewRef = useRef(onNew);
  useEffect(() => {
    onNewRef.current = onNew;
  }, [onNew]);

  useEffect(() => {
    if (!notifications) return;
    if (!seen.current) {
      seen.current = new Set(notifications.map((n) => n._id));
      return;
    }
    const fresh = notifications.filter((n) => !n.isRead && !seen.current!.has(n._id));
    notifications.forEach((n) => seen.current!.add(n._id));
    if (fresh.length === 0) return;
    playNotificationSound();
    fresh.slice(0, 3).forEach((n) => onNewRef.current?.(n));
  }, [notifications]);

  const unread = notifications?.filter((n) => !n.isRead).length ?? 0;
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\+?\)\s*/, "");
    document.title = unread > 0 ? `(${unread > 99 ? "99+" : unread}) ${base}` : base;
  }, [unread]);
}

export const relativeTime = (iso: string) => {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "upravo";
  if (diff < 3600) return `pre ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `pre ${Math.floor(diff / 3600)} h`;
  if (diff < 7 * 86400) return `pre ${Math.floor(diff / 86400)} d`;
  return new Date(iso).toLocaleDateString("sr-Latn-RS");
};

/** "Novo" (poslednja 24 sata) i "Ranije" — kao na društvenim mrežama */
export const groupNotifications = (list: AppNotification[]) => {
  const dayAgo = Date.now() - 86_400_000;
  return {
    recent: list.filter((n) => +new Date(n.createdAt) >= dayAgo),
    earlier: list.filter((n) => +new Date(n.createdAt) < dayAgo),
  };
};
