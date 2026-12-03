"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { FieldLabel, Input, Select, Textarea } from "@/components/ui/FormControls";

interface SkillOption {
  id: string;
  name: string;
}

export function ProfileSettingsClient({
  user,
  roles,
  allSkills,
}: {
  user: {
    id: string;
    name: string | null;
    email: string;
    emailVerifiedAt: string | null;
    clientProfile: {
      displayName: string;
      organization: string | null;
      industry: string | null;
      location: string | null;
      website: string | null;
      bio: string | null;
    } | null;
    freelancerProfile: {
      headline: string;
      bio: string;
      hourlyRateMinor: number;
      currency: string;
      experienceLevel: string;
      yearsExperience: number;
      availability: string;
      location: string | null;
      languages: string;
      education: string | null;
      experienceSummary: string | null;
      skills: Array<{ skillId: string }>;
    } | null;
  };
  roles: string[];
  allSkills: SkillOption[];
}) {
  const router = useRouter();
  const [name, setName] = useState(user.name ?? "");
  const [displayName, setDisplayName] = useState(
    user.clientProfile?.displayName ?? user.name ?? ""
  );
  const [organization, setOrganization] = useState(
    user.clientProfile?.organization ?? ""
  );
  const [industry, setIndustry] = useState(user.clientProfile?.industry ?? "");
  const [clientLocation, setClientLocation] = useState(
    user.clientProfile?.location ?? ""
  );
  const [clientBio, setClientBio] = useState(user.clientProfile?.bio ?? "");

  const [headline, setHeadline] = useState(user.freelancerProfile?.headline ?? "");
  const [flBio, setFlBio] = useState(user.freelancerProfile?.bio ?? "");
  const [hourlyRateMajor, setHourlyRateMajor] = useState(
    String((user.freelancerProfile?.hourlyRateMinor ?? 1500000) / 100)
  );
  const [experienceLevel, setExperienceLevel] = useState(
    user.freelancerProfile?.experienceLevel ?? "INTERMEDIATE"
  );
  const [yearsExperience, setYearsExperience] = useState(
    String(user.freelancerProfile?.yearsExperience ?? 2)
  );
  const [availability, setAvailability] = useState(
    user.freelancerProfile?.availability ?? "AVAILABLE"
  );
  const [flLocation, setFlLocation] = useState(
    user.freelancerProfile?.location ?? ""
  );
  const [languages, setLanguages] = useState(
    user.freelancerProfile?.languages ?? "English"
  );
  const [selectedSkills, setSelectedSkills] = useState<string[]>(
    user.freelancerProfile?.skills.map((s) => s.skillId) ?? []
  );

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  function toggleSkill(skillId: string) {
    setSelectedSkills((prev) =>
      prev.includes(skillId)
        ? prev.filter((id) => id !== skillId)
        : [...prev, skillId]
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErr(null);

    try {
      const payload: Record<string, unknown> = { name };
      if (roles.includes("CLIENT")) {
        payload.clientProfile = {
          displayName,
          organization,
          industry,
          location: clientLocation,
          bio: clientBio,
        };
      }
      if (roles.includes("FREELANCER")) {
        payload.freelancerProfile = {
          headline,
          bio: flBio,
          hourlyRateMinor: Math.round(Number(hourlyRateMajor || 0) * 100),
          currency: "NGN",
          experienceLevel,
          yearsExperience: Number(yearsExperience || 0),
          availability,
          location: flLocation,
          languages,
          skillIds: selectedSkills,
        };
      }

      const res = await fetch("/api/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json.ok) {
        setErr(json.error?.message || "Failed to update settings.");
      } else {
        setMsg("Profile settings saved.");
        router.refresh();
      }
    } catch {
      setErr("Network error saving settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#172554]">Account Identity</h2>
            <p className="text-sm text-slate-600">{user.email}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {user.emailVerifiedAt ? (
              <Badge tone="success">Email Verified</Badge>
            ) : (
              <Badge tone="warning">Email Unverified</Badge>
            )}
            {roles.map((role) => (
              <Badge key={role} tone="navy">
                {role}
              </Badge>
            ))}
          </div>
        </div>
        <div className="mt-4 max-w-md">
          <FieldLabel required>Account Display Name</FieldLabel>
          <Input value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
      </Card>

      {roles.includes("CLIENT") && (
        <Card>
          <h2 className="text-lg font-bold text-[#172554]">Client Profile</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel required>Client Display Name</FieldLabel>
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel>Organization</FieldLabel>
              <Input
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel>Industry</FieldLabel>
              <Input value={industry} onChange={(e) => setIndustry(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Location</FieldLabel>
              <Input
                value={clientLocation}
                onChange={(e) => setClientLocation(e.target.value)}
              />
            </div>
          </div>
          <div className="mt-4">
            <FieldLabel>Company / Client Bio</FieldLabel>
            <Textarea
              rows={3}
              value={clientBio}
              onChange={(e) => setClientBio(e.target.value)}
            />
          </div>
        </Card>
      )}

      {roles.includes("FREELANCER") && (
        <Card>
          <h2 className="text-lg font-bold text-[#172554]">Freelancer Profile</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <FieldLabel required>Professional Headline</FieldLabel>
              <Input
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                required
                minLength={4}
              />
            </div>
            <div>
              <FieldLabel required>Hourly Rate (NGN)</FieldLabel>
              <Input
                type="number"
                min={0}
                value={hourlyRateMajor}
                onChange={(e) => setHourlyRateMajor(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel>Availability</FieldLabel>
              <Select
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
              >
                <option value="AVAILABLE">Available</option>
                <option value="LIMITED">Limited</option>
                <option value="UNAVAILABLE">Unavailable</option>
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
            <div>
              <FieldLabel>Years Experience</FieldLabel>
              <Input
                type="number"
                min={0}
                max={60}
                value={yearsExperience}
                onChange={(e) => setYearsExperience(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel>Location</FieldLabel>
              <Input
                value={flLocation}
                onChange={(e) => setFlLocation(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel required>Languages</FieldLabel>
              <Input
                value={languages}
                onChange={(e) => setLanguages(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="mt-4">
            <FieldLabel required>Biography (min 20 characters)</FieldLabel>
            <Textarea
              rows={4}
              value={flBio}
              onChange={(e) => setFlBio(e.target.value)}
              required
              minLength={20}
            />
          </div>

          <div className="mt-4">
            <FieldLabel>Skills</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {allSkills.map((skill) => {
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
        </Card>
      )}

      {err ? <p className="text-sm text-[#DC2626]">{err}</p> : null}
      {msg ? <p className="text-sm text-[#16A34A]">{msg}</p> : null}

      <Button type="submit" disabled={saving}>
        {saving ? "Saving..." : "Save Profile Settings"}
      </Button>
    </form>
  );
}
