import { redirect } from "next/navigation";
import { getOptionalActor } from "@/modules/auth/policies";
import { listUserNotifications } from "@/modules/notifications/notification.service";
import { NotificationsClient } from "@/components/notifications/NotificationsClient";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");

  const { items, unreadCount } = await listUserNotifications(actor.id);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-4 text-2xl font-bold text-[#172554]">Notifications</h1>
      <NotificationsClient
        unreadCount={unreadCount}
        items={items.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          body: n.body,
          linkUrl: n.linkUrl,
          readAt: n.readAt ? n.readAt.toISOString() : null,
          createdAt: n.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
