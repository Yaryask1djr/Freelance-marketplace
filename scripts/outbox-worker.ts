import { prisma } from "@/lib/prisma";
import { processPendingOutboxEvents } from "@/modules/notifications/outbox.service";

const POLL_INTERVAL_MS = Number(process.env.OUTBOX_POLL_INTERVAL_MS ?? "5000");

let running = true;

async function loop() {
  console.log(`[OUTBOX-WORKER] Started (interval=${POLL_INTERVAL_MS}ms)`);
  while (running) {
    try {
      const processed = await processPendingOutboxEvents(50);
      if (processed > 0) {
        console.log(`[OUTBOX-WORKER] Processed ${processed} outbox event(s).`);
      }
    } catch (err) {
      console.error("[OUTBOX-WORKER] Batch processing error:", err);
    }
    if (!running) break;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  await prisma.$disconnect();
  console.log("[OUTBOX-WORKER] Shutdown complete.");
}

process.on("SIGINT", () => {
  running = false;
});
process.on("SIGTERM", () => {
  running = false;
});

void loop();
