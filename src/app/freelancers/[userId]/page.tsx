import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Lock, Paperclip } from "lucide-react";
import { getOptionalActor } from "@/modules/auth/policies";
import { createSignedFileUrl } from "@/lib/storage";
import { getPublicFreelancerByUserId } from "@/modules/profiles/profile.service";
import { formatMoney } from "@/lib/money";
import { formatUtcDate, isSafeHttpUrl } from "@/lib/utils";
import { Badge, Card, StatusBadge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function FreelancerPublicProfilePage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  const actor = await getOptionalActor();
  let profile;
  try {
    profile = await getPublicFreelancerByUserId(userId);
  } catch {
    notFound();
  }

  const ratings = profile.user.reviewsReceived.map((r) => r.rating);
  const avgRating =
    ratings.length > 0
      ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)
      : "New";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-4">
        <Link href="/freelancers" className="text-sm text-[#2563EB] hover:underline">
          ← Back to Freelancers
        </Link>
      </div>

      <Card className="mb-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-[#172554]">
                {profile.user.name}
              </h1>
              {profile.verified ? <Badge tone="success">Verified Talent</Badge> : null}
              <StatusBadge status={profile.availability} />
            </div>
            <p className="mt-1 text-base font-medium text-slate-700">
              {profile.headline}
            </p>
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
              <span>{profile.location || "Remote"}</span>
              <span>•</span>
              <span>{profile.yearsExperience} years experience</span>
              <span>•</span>
              <span>Languages: {profile.languages}</span>
              <span>•</span>
              <span>
                Completed Contracts: {profile.user.freelancerContracts.length}
              </span>
              <span>•</span>
              <span>Rating: ★ {avgRating}</span>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xl font-bold text-[#172554]">
              {formatMoney(profile.hourlyRateMinor, profile.currency)}/hr
            </p>
            <div className="mt-2 flex gap-2 sm:justify-end">
              <Link href={`/messages?recipient=${profile.user.id}`}>
                <Button size="sm">Message Freelancer</Button>
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-6 border-t border-slate-100 pt-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Professional Summary
          </h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
            {profile.bio}
          </p>
          {profile.experienceSummary ? (
            <p className="mt-3 text-sm text-slate-600">
              <strong className="text-slate-800">Experience:</strong>{" "}
              {profile.experienceSummary}
            </p>
          ) : null}
          {profile.education ? (
            <p className="mt-1 text-sm text-slate-600">
              <strong className="text-slate-800">Education:</strong>{" "}
              {profile.education}
            </p>
          ) : null}
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {profile.skills.map((fs) => (
            <Badge key={fs.id} tone="blue">
              {fs.skill.name}
            </Badge>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#172554]">Portfolio</h2>
          {profile.portfolioItems.length === 0 ? (
            <Card>
              <p className="text-sm text-slate-600">No published portfolio items yet.</p>
            </Card>
          ) : (
            profile.portfolioItems.map((item) => (
              <Card key={item.id}>
                <h3 className="font-semibold text-[#172554]">{item.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{item.summary}</p>
                {isSafeHttpUrl(item.projectUrl) ? (
                  <a
                    href={item.projectUrl!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-block text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    External Case Study →
                  </a>
                ) : null}
                {item.assets.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5">
                    {actor ? (
                      item.assets.map((asset) => (
                        <a
                          key={asset.id}
                          href={createSignedFileUrl(asset.fileKey, 600)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-medium text-[#2563EB] hover:bg-blue-100"
                        >
                          <Paperclip className="h-3 w-3" />
                          <span>{asset.fileName}</span>
                          <Download className="h-3 w-3" />
                        </a>
                      ))
                    ) : (
                      <Link
                        href="/login"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#2563EB]"
                      >
                        <Lock className="h-3 w-3" />
                        Sign in to download {item.assets.length} attachment
                        {item.assets.length === 1 ? "" : "s"}
                      </Link>
                    )}
                  </div>
                ) : null}
              </Card>
            ))
          )}
        </div>

        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#172554]">Client Reviews</h2>
          {profile.user.reviewsReceived.length === 0 ? (
            <Card>
              <p className="text-sm text-slate-600">No contract reviews recorded yet.</p>
            </Card>
          ) : (
            profile.user.reviewsReceived.map((review) => (
              <Card key={review.id}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#172554]">
                    {review.reviewer.name}
                  </span>
                  <Badge tone="warning">★ {review.rating}/5</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Contract: {review.contract.title} • {formatUtcDate(review.createdAt)}
                </p>
                <p className="mt-2 text-sm text-slate-700">{review.comment}</p>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
