"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

export function ProjectStatusActions({
  projectId,
  status,
}: {
  projectId: string;
  status: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function changeStatus(nextStatus: string) {
    setLoading(true);
    await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    setLoading(false);
    router.refresh();
  }

  if (status === "DRAFT") {
    return (
      <Button
        size="sm"
        onClick={() => changeStatus("PUBLISHED")}
        disabled={loading}
      >
        Publish
      </Button>
    );
  }
  if (status === "PUBLISHED") {
    return (
      <>
        <Button
          size="sm"
          variant="outline"
          onClick={() => changeStatus("PAUSED")}
          disabled={loading}
        >
          Pause
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => changeStatus("CLOSED")}
          disabled={loading}
        >
          Close
        </Button>
      </>
    );
  }
  if (status === "PAUSED") {
    return (
      <Button
        size="sm"
        onClick={() => changeStatus("PUBLISHED")}
        disabled={loading}
      >
        Resume
      </Button>
    );
  }
  return null;
}
