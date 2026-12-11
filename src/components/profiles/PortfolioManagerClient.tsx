"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { FieldLabel, Input, Textarea } from "@/components/ui/FormControls";

interface PortfolioItemView {
  id: string;
  title: string;
  summary: string;
  projectUrl: string | null;
  isPublished: boolean;
  assets: Array<{ id: string; fileName: string; downloadUrl: string }>;
}

export function PortfolioManagerClient({ items }: { items: PortfolioItemView[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [projectUrl, setProjectUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const assets = [];
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("scope", "portfolio");
        const upRes = await fetch("/api/uploads", { method: "POST", body: fd });
        const upJson = await upRes.json();
        if (!upJson.ok) {
          setError(upJson.error?.message || "Attachment upload failed.");
          setSubmitting(false);
          return;
        }
        assets.push({
          fileKey: upJson.data.fileKey,
          fileName: upJson.data.fileName,
          mimeType: upJson.data.mimeType,
          sizeBytes: upJson.data.sizeBytes,
        });
      }

      const res = await fetch("/api/portfolio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          summary,
          projectUrl,
          isPublished: true,
          assets,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message || "Could not create portfolio item.");
      } else {
        setTitle("");
        setSummary("");
        setProjectUrl("");
        setFile(null);
        router.refresh();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(itemId: string) {
    await fetch(`/api/portfolio/${itemId}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="text-base font-bold text-[#172554]">Add Portfolio Entry</h2>
        <form onSubmit={handleCreate} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel required>Title</FieldLabel>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={3}
              />
            </div>
            <div>
              <FieldLabel>Case Study URL</FieldLabel>
              <Input
                type="url"
                value={projectUrl}
                onChange={(e) => setProjectUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
          </div>
          <div>
            <FieldLabel required>Summary</FieldLabel>
            <Textarea
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              required
              minLength={10}
            />
          </div>
          <div>
            <FieldLabel>Optional Attachment (PNG/JPG/PDF/TXT, max 10MB)</FieldLabel>
            <input
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="text-sm text-slate-600"
            />
          </div>
          {error ? <p className="text-sm text-[#DC2626]">{error}</p> : null}
          <Button type="submit" disabled={submitting}>
            {submitting ? "Saving..." : "Add Portfolio Entry"}
          </Button>
        </form>
      </Card>

      <div className="space-y-3">
        {items.map((item) => (
          <Card key={item.id} className="flex flex-col justify-between gap-4 sm:flex-row">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-[#172554]">{item.title}</h3>
                <Badge tone={item.isPublished ? "success" : "neutral"}>
                  {item.isPublished ? "Published" : "Hidden"}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-slate-600">{item.summary}</p>
              {item.assets.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {item.assets.map((a) => (
                    <a
                      key={a.id}
                      href={a.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-medium text-[#2563EB] hover:bg-blue-100"
                    >
                      <Paperclip className="h-3 w-3" />
                      <span>{a.fileName}</span>
                      <Download className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleDelete(item.id)}
            >
              Remove
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}
