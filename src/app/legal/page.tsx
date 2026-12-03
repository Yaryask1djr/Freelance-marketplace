import { Card } from "@/components/ui/Card";

export default function LegalPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold text-[#172554]">
        Terms, Privacy & Platform Disclosures
      </h1>
      <Card>
        <h2 className="text-lg font-semibold text-[#172554]">Terms of Use</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          FreelanceMarket coordinates project discovery, proposal comparison,
          contract snapshots, milestone tracking, and dispute intake. The MVP
          does not provide regulated legal escrow, tax advice, insurance, or
          court-equivalent arbitration.
        </p>
      </Card>
      <Card>
        <h2 className="text-lg font-semibold text-[#172554]">Privacy & Data Handling</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          Private contract details, messages, deliverables, and payment records
          are restricted to authorized contract participants and assigned staff.
          Uploaded files are stored privately and accessed only via short-lived
          signed URLs.
        </p>
      </Card>
      <Card>
        <h2 className="text-lg font-semibold text-[#172554]">Acceptable Use</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          Fraudulent listings, abusive messaging, off-platform solicitation to
          evade accountability, and malicious uploads are prohibited and may
          result in account suspension.
        </p>
      </Card>
    </div>
  );
}
