"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

const FULL_TEXT = "Start Hiring or Freelancing";

export function TypewriterCtaButton() {
  const [charCount, setCharCount] = useState(FULL_TEXT.length);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    let count = 0;
    let pauseTicks = 0;

    const timer = window.setInterval(() => {
      if (count < FULL_TEXT.length) {
        count += 1;
        setCharCount(count);
      } else if (pauseTicks < 28) {
        pauseTicks += 1;
      } else {
        count = 0;
        pauseTicks = 0;
        setCharCount(0);
      }
    }, 65);

    return () => window.clearInterval(timer);
  }, []);

  const visibleText = FULL_TEXT.slice(0, charCount);

  return (
    <Link href="/register" aria-label={FULL_TEXT}>
      <Button
        size="lg"
        className="fm-pop-button relative bg-white px-6 text-[#172554] hover:bg-blue-50"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2563EB]" />
        <span className="relative inline-flex items-center font-semibold">
          {/* Reserve stable width to prevent layout jitter while typing */}
          <span className="invisible" aria-hidden="true">
            {FULL_TEXT}
          </span>
          <span className="absolute inset-0 flex items-center justify-center whitespace-nowrap">
            {visibleText}
          </span>
        </span>
      </Button>
    </Link>
  );
}
