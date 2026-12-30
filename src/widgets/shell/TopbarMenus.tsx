import { useEffect, useRef, useState, ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import toast from "react-hot-toast";
import { LuBell, LuCheckCheck, LuKeyRound, LuLaptop, LuLogOut, LuMonitor, LuMoon, LuSun, LuVolume2, LuVolumeX } from "react-icons/lu";
import ChangePasswordDialog from "@features/auth/ui/ChangePasswordDialog";
import SessionsDialog from "@features/auth/ui/SessionsDialog";
import { useAuth } from "@app/providers/AuthContext";
import { ThemePreference, useTheme } from "@app/providers/ThemeContext";
import { isManager, paths } from "@app/paths";
import Avatar from "@shared/ui/avatar/Avatar";
import ScriptSwitch from "@shared/ui/ScriptSwitch";
import { roleLabel } from "@shared/lib/format";
import { AppNotification, groupNotifications, useMarkAllNotificationsRead, useMarkNotificationRead, useNotificationAlerts, useNotifications } from "@features/notifications/hooks";
import { isNotificationSoundOn, playNotificationSound, setNotificationSoundOn, unlockNotificationSound } from "@features/notifications/sound";
import NotificationItem from "@features/notifications/ui/NotificationItem";
import { notificationTarget } from "@features/notifications/target";

function Popover({ trigger, children, width = "w-80" }: { trigger: (toggle: () => void, open: boolean) => ReactNode; children: (close: () => void) => ReactNode; width?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {trigger(() => setOpen((v) => !v), open)}
      {open && (
        <div className={`absolute right-0 top-full z-50 mt-2 ${width} max-w-[calc(100vw-1.5rem)] rounded-xl border border-gray-200 bg-white shadow-theme-lg dark:border-gray-800 dark:bg-gray-900`}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

const iconButton =
  "relative flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-white";

export function NotificationsMenu() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data } = useNotifications();
  const list = data ?? [];
  const markAll = useMarkAllNotificationsRead();
  const markOne = useMarkNotificationRead();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [soundOn, setSoundOn] = useState(isNotificationSoundOn);
  const unread = list.filter((n) => !n.isRead).length;

  // Klik na obaveštenje: pročitano + otvara korisnika ili oblast na koju se odnosi
  const open = (n: AppNotification, close?: () => void) => {
    if (!n.isRead) markOne.mutate(n._id);
    const to = notificationTarget(n);
    close?.();
    if (to) navigate(to);
  };

  // Novo obaveštenje: zvuk i kratka poruka dole (kao na društvenim mrežama)
  useEffect(unlockNotificationSound, []);
  useNotificationAlerts(data, (n) =>
    toast((t) => (
      <button type="button" className="flex items-start gap-2 text-left text-sm" onClick={() => { toast.dismiss(t.id); open(n); }}>
        <LuBell className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
        <span>{n.message}</span>
      </button>
    ), { duration: 7000, position: "bottom-left" })
  );

  const shown = filter === "unread" ? list.filter((n) => !n.isRead) : list;
  const { recent, earlier } = groupNotifications(shown);
  const toggleSound = () => {
    setNotificationSoundOn(!soundOn);
    setSoundOn(!soundOn);
    if (!soundOn) playNotificationSound();
  };

  return (
    <Popover
      width="w-[380px]"
      trigger={(toggle, isOpen) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={isOpen}
          className={`${iconButton} ${isOpen ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400" : ""}`}
          aria-label={`Obaveštenja${unread ? ` (${unread} nepročitanih)` : ""}`}
        >
          <LuBell className="h-[18px] w-[18px]" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-error-500 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-gray-900">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      )}
    >
      {(close) => (
        <div className="flex max-h-[min(640px,calc(100vh-6rem))] flex-col">
          <div className="flex items-center justify-between px-4 pb-2 pt-3">
            <p className="text-lg font-bold text-gray-900 dark:text-white">Obaveštenja</p>
            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={soundOn}
              aria-label={soundOn ? "Isključi zvuk obaveštenja" : "Uključi zvuk obaveštenja"}
              title={soundOn ? "Zvuk je uključen" : "Zvuk je isključen"}
              className={iconButton}
            >
              {soundOn ? <LuVolume2 className="h-4 w-4" /> : <LuVolumeX className="h-4 w-4" />}
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 px-4 pb-2">
            <div className="flex gap-1.5" role="group" aria-label="Prikaz obaveštenja">
              {(["all", "unread"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={`rounded-full px-3 py-1 text-sm font-medium transition ${
                    filter === f ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300" : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
                  }`}
                >
                  {f === "all" ? "Sva" : `Nepročitana${unread ? ` (${unread})` : ""}`}
                </button>
              ))}
            </div>
            {unread > 0 && (
              <button type="button" onClick={() => markAll.mutate()} className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400">
                <LuCheckCheck className="h-3.5 w-3.5" /> Označi sve kao pročitano
              </button>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {shown.length === 0 && (
              <p className="px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400">{filter === "unread" ? "Sve je pročitano." : "Nema obaveštenja."}</p>
            )}
            {[
              { label: "Novo", items: recent },
              { label: "Ranije", items: earlier },
            ]
              .filter((g) => g.items.length > 0)
              .map((g) => (
                <section key={g.label} aria-label={g.label}>
                  <p className="px-2 pb-1 pt-2 text-sm font-semibold text-gray-900 dark:text-white">{g.label}</p>
                  <ul className="space-y-0.5">
                    {g.items.map((n) => (
                      <li key={n._id}>
                        <NotificationItem compact n={n} onOpen={(x) => open(x, close)} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
          </div>
          {isManager(user?.role) && (
            <Link
              to={paths.notifications}
              onClick={close}
              className="block border-t border-gray-100 px-4 py-2.5 text-center text-sm font-medium text-brand-600 hover:bg-gray-50 dark:border-gray-800 dark:text-brand-400 dark:hover:bg-white/[0.03]"
            >
              Prikaži sva obaveštenja
            </Link>
          )}
        </div>
      )}
    </Popover>
  );
}

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string; icon: ReactNode }> = [
  { value: "light", label: "Svetla", icon: <LuSun className="h-4 w-4" /> },
  { value: "dark", label: "Tamna", icon: <LuMoon className="h-4 w-4" /> },
  { value: "system", label: "Sistem", icon: <LuMonitor className="h-4 w-4" /> },
];

export function UserMenu() {
  const { user, logout } = useAuth();
  const { preference, setPreference } = useTheme();
  const navigate = useNavigate();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);

  return (
    <>
    <Popover
      width="w-64"
      trigger={(toggle) => (
        <button type="button" onClick={toggle} className="flex items-center gap-2.5 rounded-lg p-1 pr-2 transition hover:bg-gray-100 dark:hover:bg-white/5" aria-label="Korisnički meni">
          <Avatar name={user?.name} lastName={user?.lastName} size="sm" />
          <span className="hidden text-left leading-tight md:block">
            <span className="block text-sm font-medium text-gray-900 dark:text-white">
              {user?.name} {user?.lastName}
            </span>
            <span className="block text-xs text-gray-500 dark:text-gray-400">{roleLabel(user?.role)}</span>
          </span>
        </button>
      )}
    >
      {(close) => (
        <div className="p-1.5">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
              {user?.name} {user?.lastName}
            </p>
            <p className="truncate text-xs text-gray-500 dark:text-gray-400">{user?.email}</p>
          </div>
          <div className="my-1 h-px bg-gray-100 dark:bg-gray-800" />
          <p className="px-3 pb-1 pt-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">Tema</p>
          <div className="mx-1.5 mb-1.5 grid grid-cols-3 gap-1 rounded-lg bg-gray-100 p-1 dark:bg-white/[0.04]">
            {THEME_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => setPreference(o.value)}
                aria-pressed={preference === o.value}
                className={`flex flex-col items-center gap-1 rounded-md py-1.5 text-[11px] font-medium transition ${
                  preference === o.value
                    ? "bg-brand-600 text-white shadow-theme-xs"
                    : "text-[#005A8C] hover:bg-[#0072B2]/15 dark:text-[#8CCBF2] dark:hover:bg-[#0072B2]/25"
                }`}
              >
                {o.icon}
                {o.label}
              </button>
            ))}
          </div>
          <p className="px-3 pb-1 pt-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">Pismo</p>
          <ScriptSwitch className="mx-1.5 mb-1.5" />
          <div className="my-1 h-px bg-gray-100 dark:bg-gray-800" />
          <button
            type="button"
            onClick={() => {
              close();
              setPasswordOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
          >
            <LuKeyRound className="h-4 w-4 text-gray-400" /> Promeni lozinku
          </button>
          <button
            type="button"
            onClick={() => {
              close();
              setSessionsOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
          >
            <LuLaptop className="h-4 w-4 text-gray-400" /> Prijavljeni uređaji
          </button>
          <button
            type="button"
            onClick={async () => {
              close();
              await logout();
              navigate(paths.signIn);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
          >
            <LuLogOut className="h-4 w-4 text-gray-400" /> Odjavi se
          </button>
        </div>
      )}
    </Popover>
    <ChangePasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    <SessionsDialog open={sessionsOpen} onClose={() => setSessionsOpen(false)} />
    </>
  );
}
