import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export default function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold text-[#172554]">How FreelanceMarket Works</h1>
      <p className="mt-2 text-slate-600">
        A structured procurement workflow designed for clarity, accountability,
        and traceable delivery.
      </p>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <Card>
          <h2 className="text-xl font-bold text-[#172554]">For Clients</h2>
          <ol className="mt-4 space-y-3 text-sm text-slate-700">
            <li>1. Publish a detailed project brief with budget range and required skills.</li>
            <li>2. Review, shortlist, and compare proposals from qualified freelancers.</li>
            <li>3. Accept one proposal to create an immutable contract snapshot atomically.</li>
            <li>4. Fund milestones, review deliverables, request revisions or approve work.</li>
            <li>5. Release approved funds and leave a verified contract review.</li>
          </ol>
          <Link href="/register" className="mt-5 inline-block">
            <Button>Post a Project</Button>
          </Link>
        </Card>

        <Card>
          <h2 className="text-xl font-bold text-[#172554]">For Freelancers</h2>
          <ol className="mt-4 space-y-3 text-sm text-slate-700">
            <li>1. Build a credible profile with verified skills and portfolio case studies.</li>
            <li>2. Search open projects, save opportunities, and submit tailored proposals.</li>
            <li>3. Track milestone funding before starting execution on active contracts.</li>
            <li>4. Submit versioned deliverables and communicate inside private contract threads.</li>
            <li>5. Receive released earnings into your available ledger balance.</li>
          </ol>
          <Link href="/projects" className="mt-5 inline-block">
            <Button variant="secondary">Explore Open Projects</Button>
          </Link>
        </Card>
      </div>
    </div>
  );
}
