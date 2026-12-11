"use client";

import { useEffect, useState } from "react";

const PREFIX = "Hire trusted professionals and manage ";
const HIGHLIGHT = "every milestone";
const SUFFIX = " in one workspace.";
const FULL_TEXT = `${PREFIX}${HIGHLIGHT}${SUFFIX}`;

export function HeroTypewriterHeadline() {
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
      } else if (pauseTicks < 48) {
        pauseTicks += 1;
      } else {
        count = 0;
        pauseTicks = 0;
        setCharCount(0);
      }
    }, 52);

    return () => window.clearInterval(timer);
  }, []);

  const prefixEnd = PREFIX.length;
  const highlightEnd = PREFIX.length + HIGHLIGHT.length;

  const visiblePrefix = PREFIX.slice(0, Math.min(charCount, prefixEnd));
  const visibleHighlight =
    charCount > prefixEnd
      ? HIGHLIGHT.slice(0, Math.min(charCount - prefixEnd, HIGHLIGHT.length))
      : "";
  const visibleSuffix =
    charCount > highlightEnd ? SUFFIX.slice(0, charCount - highlightEnd) : "";

  return (
    <h1
      aria-label={FULL_TEXT}
      className="relative text-3xl font-bold leading-snug tracking-tight text-white sm:text-5xl sm:leading-tight"
    >
      {/* Invisible full-length spacer keeps box height steady while typing */}
      <span className="invisible select-none" aria-hidden="true">
        {PREFIX}
        <span>{HIGHLIGHT}</span>
        {SUFFIX}
      </span>

      <span className="fm-neon-text absolute inset-0 block">
        <span>{visiblePrefix}</span>
        {visibleHighlight ? (
          <span className="fm-neon-highlight bg-gradient-to-r from-blue-200 via-sky-300 to-emerald-300 bg-clip-text text-transparent">
            {visibleHighlight}
          </span>
        ) : null}
        <span>{visibleSuffix}</span>
      </span>
    </h1>
  );
}
