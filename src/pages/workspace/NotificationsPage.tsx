import { useState } from "react";
import { useNavigate } from "react-router";
import { LuBell, LuCheckCheck } from "react-icons/lu";
import PageHeader from "@shared/ui/page/PageHeader";
import { Card } from "@shared/ui/card/Card";
import Tabs from "@shared/ui/tabs/Tabs";
import Button from "@shared/ui/button/Button";
import EmptyState, { ErrorState } from "@shared/ui/feedback/EmptyState";
import { Skeleton } from "@shared/ui/feedback/Spinner";
import { AppNotification, groupNotifications, useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from "@features/notifications/hooks";
import NotificationItem from "@features/notifications/ui/NotificationItem";
import { notificationTarget } from "@features/notifications/target";

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { data = [], isLoading, isError, refetch } = useNotifications();
  const markAll = useMarkAllNotificationsRead();
  const markOne = useMarkNotificationRead();
  const [filter, setFilter] = useState<"unread" | "all">("all");

  const unread = data.filter((n) => !n.isRead);
  const rows = filter === "unread" ? unread : data;
  const { recent, earlier } = groupNotifications(rows);
  const open = (n: AppNotification) => {
    if (!n.isRead) markOne.mutate(n._id);
    const to = notificationTarget(n);
    if (to) navigate(to);
  };

  return (
    <>
      <PageHeader
        title="Obaveštenja"
        description="Specifikacije koje ističu, zalihe, uplate i unosi osoblja. Klik na obaveštenje otvara korisnika ili stranicu na koju se odnosi."
        actions={
          unread.length > 0 && (
            <Button variant="outline" size="sm" startIcon={<LuCheckCheck className="h-4 w-4" />} loading={markAll.isPending} onClick={() => markAll.mutate()}>
              Označi sve kao pročitano
            </Button>
          )
        }
      />
      <Tabs
        className="mb-4"
        value={filter}
        onChange={setFilter}
        items={[
          { value: "all", label: "Sva", count: data.length },
          { value: "unread", label: "Nepročitana", count: unread.length },
        ]}
      />
      {isError ? (
        <ErrorState message="Obaveštenja nisu učitana." onRetry={() => refetch()} />
      ) : (
        <Card className="max-w-3xl">
          {isLoading ? (
            <div className="space-y-3 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
          ) : rows.length === 0 ? (
            <EmptyState icon={<LuBell />} title={filter === "unread" ? "Sve je pročitano" : "Nema obaveštenja"} />
          ) : (
            <div className="p-2">
              {[
                { label: "Novo", items: recent },
                { label: "Ranije", items: earlier },
              ]
                .filter((g) => g.items.length > 0)
                .map((g) => (
                  <section key={g.label} aria-label={g.label}>
                    <h2 className="px-3 pb-1 pt-3 text-sm font-semibold text-gray-900 dark:text-white">{g.label}</h2>
                    <ul className="space-y-0.5">
                      {g.items.map((n) => (
                        <li key={n._id}>
                          <NotificationItem n={n} onOpen={open} />
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
            </div>
          )}
        </Card>
      )}
    </>
  );
}
