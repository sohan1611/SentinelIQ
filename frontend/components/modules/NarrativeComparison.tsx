"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Badge } from "../ui/Badge";

interface Statement {
  period: string; // e.g. "Q1 2023"
  quote: string;
  sentiment: "OPTIMISTIC" | "CAUTIONARY" | "NEUTRAL";
}

interface NarrativeComparisonProps {
  left: Statement;
  right: Statement;
  contradictionAlert?: string;
  alertSeverity?: "moderate" | "severe";
}

export function NarrativeQuote({ quote }: { quote: string }) {
  const id = useId();
  const paragraphRef = useRef<HTMLParagraphElement>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isClipped, setIsClipped] = useState(false);

  useEffect(() => {
    const paragraph = paragraphRef.current;
    if (!paragraph || isExpanded) return;

    const updateClipping = () => setIsClipped(paragraph.scrollHeight > paragraph.clientHeight);
    updateClipping();
    const observer = new ResizeObserver(updateClipping);
    observer.observe(paragraph);
    return () => observer.disconnect();
  }, [isExpanded, quote]);

  return (
    <div className="w-full flex-1 mb-4">
      <p
        id={id}
        ref={paragraphRef}
        className={`font-sans text-[14px] text-text-primary italic leading-relaxed [overflow-wrap:anywhere] ${isExpanded ? "" : "line-clamp-4"}`}
      >
        &quot;{quote}&quot;
      </p>
      {(isExpanded || isClipped) && (
        <button
          type="button"
          aria-controls={id}
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded((expanded) => !expanded)}
          className="mt-2 font-sans text-[12px] font-medium text-navy hover:underline"
        >
          {isExpanded ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}

export function NarrativeComparison({ left, right, contradictionAlert, alertSeverity }: NarrativeComparisonProps) {
  const sentimentMap = {
    OPTIMISTIC: "strong", // green
    CAUTIONARY: "moderate", // amber
    NEUTRAL: "low",
  } as const;

  return (
    <div className="w-full">
      <div className="flex flex-col md:flex-row border-t border-b border-border divide-y md:divide-y-0 md:divide-x divide-border">
        {/* Left Column */}
        <div className="min-w-0 flex-1 p-4 flex flex-col items-start bg-surface">
          <div className="font-mono text-[11px] text-text-secondary mb-3">{left.period}</div>
          <NarrativeQuote quote={left.quote} />
          <Badge risk={sentimentMap[left.sentiment]}>{left.sentiment}</Badge>
        </div>

        {/* Right Column */}
        <div className="min-w-0 flex-1 p-4 flex flex-col items-start bg-surface">
          <div className="font-mono text-[11px] text-text-secondary mb-3">{right.period}</div>
          <NarrativeQuote quote={right.quote} />
          <Badge risk={sentimentMap[right.sentiment]}>{right.sentiment}</Badge>
        </div>
      </div>

      {contradictionAlert && (
        <div className={`mt-4 pl-4 py-1 ${alertSeverity === "severe" ? "border-l-[3px] border-risk-high" : "border-l-[1px] border-risk-moderate"}`}>
          <p className={`font-sans text-[13px] ${alertSeverity === "severe" ? "text-risk-high" : "text-risk-moderate"}`}>
            {contradictionAlert}
          </p>
        </div>
      )}
    </div>
  );
}
