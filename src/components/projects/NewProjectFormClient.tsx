"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FieldLabel, Input, Select, Textarea } from "@/components/ui/FormControls";

export function NewProjectFormClient({
  categories,
  skills,
}: {
  categories: Array<{ id: string; name: string }>;
  skills: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [budgetType, setBudgetType] = useState<"FIXED" | "HOURLY">("FIXED");
  const [budgetMinMajor, setBudgetMinMajor] = useState("");
  const [budgetMaxMajor, setBudgetMaxMajor] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("INTERMEDIATE");
  const [durationLabel, setDurationLabel] = useState("1-2 months");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [briefFile, setBriefFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleSkill(id: string) {
    setSelectedSkills((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  }

  async function submitProject(status: "DRAFT" | "PUBLISHED") {
    setError(null);
    setLoading(true);
    try {
      const attachments = [];
      if (briefFile) {
        const fd = new FormData();
        fd.append("file", briefFile);
        fd.append("scope", "project");
        const upRes = await fetch("/api/uploads", { method: "POST", body: fd });
        const upJson = await upRes.json();
        if (!upJson.ok) {
          setError(upJson.error?.message || "Attachment upload failed.");
          setLoading(false);
          return;
        }
        attachments.push({
          fileKey: upJson.data.fileKey,
          fileName: upJson.data.fileName,
          mimeType: upJson.data.mimeType,
          sizeBytes: upJson.data.sizeBytes,
        });
      }

      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          categoryId: categoryId || null,
          budgetType,
          currency: "NGN",
          budgetMin: budgetMinMajor
            ? Math.round(Number(budgetMinMajor) * 100)
            : null,
          budgetMax: budgetMaxMajor
            ? Math.round(Number(budgetMaxMajor) * 100)
            : null,
          experienceLevel,
          durationLabel,
          skillIds: selectedSkills,
          ...(attachments.length > 0 ? { attachments } : {}),
          status,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message || "Failed to save project.");
        setLoading(false);
        return;
      }
      router.push("/client");
      router.refresh();
    } catch {
      setError("Network error creating project.");
      setLoading(false);
    }
  }

  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitProject("PUBLISHED");
        }}
        className="space-y-4"
      >
        <div>
          <FieldLabel htmlFor="title" required>
            Project Title
          </FieldLabel>
          <Input
            id="title"
            required
            minLength={5}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Build B2B Vendor Onboarding Portal"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel>Category</FieldLabel>
            <Select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Select category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel>Experience Level</FieldLabel>
            <Select
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value)}
            >
              <option value="ENTRY">Entry</option>
              <option value="INTERMEDIATE">Intermediate</option>
              <option value="EXPERT">Expert</option>
            </Select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <FieldLabel>Budget Type</FieldLabel>
            <Select
              value={budgetType}
              onChange={(e) => setBudgetType(e.target.value as "FIXED" | "HOURLY")}
            >
              <option value="FIXED">Fixed Price</option>
              <option value="HOURLY">Hourly Rate</option>
            </Select>
          </div>
          <div>
            <FieldLabel>Min Budget (NGN)</FieldLabel>
            <Input
              type="number"
              min={0}
              value={budgetMinMajor}
              onChange={(e) => setBudgetMinMajor(e.target.value)}
              placeholder="e.g. 500000"
            />
          </div>
          <div>
            <FieldLabel>Max Budget (NGN)</FieldLabel>
            <Input
              type="number"
              min={0}
              value={budgetMaxMajor}
              onChange={(e) => setBudgetMaxMajor(e.target.value)}
              placeholder="e.g. 900000"
            />
          </div>
          <div>
            <FieldLabel>Expected Duration</FieldLabel>
            <Input
              value={durationLabel}
              onChange={(e) => setDurationLabel(e.target.value)}
            />
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="description" required>
            Project Scope & Deliverables
          </FieldLabel>
          <Textarea
            id="description"
            rows={6}
            required
            minLength={20}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe goals, technical requirements, expected deliverables, and acceptance criteria..."
          />
        </div>

        <div>
          <FieldLabel>Required Skills</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => {
              const active = selectedSkills.includes(skill.id);
              return (
                <button
                  key={skill.id}
                  type="button"
                  onClick={() => toggleSkill(skill.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {skill.name}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <FieldLabel>Optional Brief Attachment (PNG/JPG/PDF/TXT/ZIP, max 10MB)</FieldLabel>
          <input
            type="file"
            onChange={(e) => setBriefFile(e.target.files?.[0] ?? null)}
            className="text-sm text-slate-600"
          />
        </div>

        {error ? <p className="text-sm text-[#DC2626]">{error}</p> : null}

        <div className="flex flex-wrap gap-3 pt-2">
          <Button type="submit" disabled={loading}>
            {loading ? "Publishing..." : "Publish Project"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => submitProject("DRAFT")}
          >
            Save as Draft
          </Button>
        </div>
      </form>
    </Card>
  );
}
