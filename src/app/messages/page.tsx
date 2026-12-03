import { redirect } from "next/navigation";
import { getOptionalActor } from "@/modules/auth/policies";
import { listUserConversations } from "@/modules/messaging/messaging.service";
import { MessagesClient } from "@/components/messaging/MessagesClient";

export const dynamic = "force-dynamic";

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ conversationId?: string; recipient?: string }>;
}) {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");

  const sp = await searchParams;
  const conversations = await listUserConversations(actor.id);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#172554]">Messages</h1>
        <p className="text-sm text-slate-600">
          Private, persisted messaging strictly limited to conversation members.
        </p>
      </div>

      <MessagesClient
        currentUserId={actor.id}
        initialConversations={conversations.map((c) => ({
          id: c.id,
          title: c.title,
          unreadCount: c.unreadCount,
          project: c.project,
          contract: c.contract,
          members: c.members.map((m) => ({
            user: { id: m.user.id, name: m.user.name },
          })),
          messages: c.messages.map((m) => ({
            id: m.id,
            body: m.body,
            createdAt: m.createdAt.toISOString(),
          })),
        }))}
        initialSelectedId={sp.conversationId ?? null}
        initialRecipientId={sp.recipient ?? null}
      />
    </div>
  );
}
