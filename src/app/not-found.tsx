import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <Card className="text-center">
        <h1 className="text-xl font-bold text-[#172554]">Page Not Found</h1>
        <p className="mt-2 text-sm text-slate-600">
          The requested page or resource could not be found or is unavailable.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <Link href="/">
            <Button>Return Home</Button>
          </Link>
          <Link href="/projects">
            <Button variant="outline">Browse Projects</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
