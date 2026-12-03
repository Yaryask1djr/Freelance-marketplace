"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatUtcDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";

interface NotificationView {
  id: string;
  type: string;
  title: string;
  body: string;
  linkUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

export function NotificationsClient({
  items,
  unreadCount,
}: {
  items: NotificationView[];
  unreadCount: number;
}) {
  const router = useRouter();

  async function markAll() {
    await fetch("/api/notifications", { method: "POST" });
    router.refresh();
  }

  async function markOne(id: string) {
    await fetch(`/api/notifications/${id}/read`, { method: "POST" });
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">{unreadCount} unread</p>
        {unreadCount > 0 ? (
          <Button size="sm" variant="outline" onClick={markAll}>
            Mark All Read
          </Button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-600">No notifications yet.</p>
        </Card>
      ) : (
        items.map((n) => (
          <Card
            key={n.id}
            className={!n.readAt ? "border-blue-200 bg-blue-50/30" : undefined}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone={!n.readAt ? "blue" : "neutral"}>{n.type}</Badge>
                  <h2 className="text-sm font-bold text-[#172554]">{n.title}</h2>
                </div>
                <p className="mt-1 text-sm text-slate-700">{n.body}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {formatUtcDateTime(n.createdAt)}
                </p>
              </div>
              <div className="flex gap-2">
                {n.linkUrl ? (
                  <Link href={n.linkUrl}>
                    <Button size="sm" variant="outline">
                      Open
                    </Button>
                  </Link>
                ) : null}
                {!n.readAt ? (
                  <Button size="sm" variant="ghost" onClick={() => markOne(n.id)}>
                    Mark Read
                  </Button>
                ) : null}
              </div>
            </div>
          </Card>
        ))
      )}
    </div>
  );
}
