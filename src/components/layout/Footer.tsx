import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-4 sm:px-6 lg:px-8">
        <div>
          <p className="text-base font-bold text-[#172554]">FreelanceMarket</p>
          <p className="mt-2 text-sm text-slate-600">
            Structured project procurement, milestone delivery, and auditable
            marketplace collaboration.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold text-[#172554]">Marketplace</p>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
            <li>
              <Link href="/projects" className="hover:text-[#2563EB]">
                Browse Projects
              </Link>
            </li>
            <li>
              <Link href="/freelancers" className="hover:text-[#2563EB]">
                Explore Talent
              </Link>
            </li>
            <li>
              <Link href="/how-it-works" className="hover:text-[#2563EB]">
                How It Works
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-[#172554]">Trust & Safety</p>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
            <li>
              <Link href="/legal" className="hover:text-[#2563EB]">
                Terms & Privacy
              </Link>
            </li>
            <li>
              <Link href="/support" className="hover:text-[#2563EB]">
                Support & Reporting
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-[#172554]">Payment Notice</p>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            Development build uses a simulated payment mode for testing milestone
            funding, webhooks, and ledger reconciliation. No real funds are collected.
          </p>
        </div>
      </div>
    </footer>
  );
}
