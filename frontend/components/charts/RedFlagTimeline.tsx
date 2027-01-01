import * as React from "react";
import { flagEventDate, flagEventTime, flagLabel, normalizeSeverity } from "@/lib/utils/redFlag";
import type { RedFlag } from "@/types/analysis";

interface RedFlagTimelineProps {
  flags: readonly RedFlag[];
}

export function RedFlagTimeline({ flags }: RedFlagTimelineProps) {
  const dotColors = {
    severe: "bg-risk-severe",
    high: "bg-risk-high",
    moderate: "bg-risk-moderate",
  };

  const severityLabels = {
    severe: "Severe",
    high: "High",
    moderate: "Moderate",
  };

  const events = flags.map((flag) => ({
    flag,
    time: flagEventTime(flag),
    severity: normalizeSeverity(flag.severity),
  }));
  const dated = events.filter((event) => Number.isFinite(event.time)).sort((a, b) => a.time - b.time);
  const undated = events.filter((event) => !Number.isFinite(event.time));

  return (
    <div className="w-full">
      {dated.length > 0 && (
        <div className="relative w-full overflow-hidden after:absolute after:inset-y-0 after:right-0 after:w-4 after:bg-gradient-to-r after:from-transparent after:to-canvas after:pointer-events-none print:overflow-visible print:after:hidden">
          <div className="overflow-x-auto pt-2 no-scrollbar print:overflow-visible">
            <ul role="list" className="flex min-w-max px-4 list-none print:min-w-0 print:flex-wrap print:gap-y-3 print:px-0">
              {dated.map(({ flag, severity }) => {
                const date = flagEventDate(flag);
                return (
                  <li
                    key={flag.id}
                    className="flex w-28 shrink-0 grow flex-col items-center print:w-1/5"
                    aria-label={`${severityLabels[severity]} severity: ${flag.description}, ${date}`}
                    title={flag.description}
                  >
                    <div aria-hidden="true" className="flex h-7 w-full items-end justify-center px-2 mb-1 text-center font-sans text-[10px] md:text-[11px] leading-[14px] text-text-primary">
                      <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{flagLabel(flag)}</span>
                    </div>
                    <div aria-hidden="true" className={`w-[6px] h-[6px] md:w-[8px] md:h-[8px] rounded-full ${dotColors[severity]}`} />
                    <div aria-hidden="true" className={`w-px h-4 md:h-5 ${dotColors[severity]}`} />
                    <div aria-hidden="true" className="w-full border-t border-border pt-1 px-1 text-center font-mono text-[10px] md:text-[11px] text-text-secondary [overflow-wrap:anywhere]">
                      {date}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
      {undated.length > 0 && (
        <div className="pt-3">
          <h3 className="font-sans text-[11px] font-medium uppercase tracking-[0.07em] text-text-secondary mb-2">Undated</h3>
          <ul className="flex flex-col gap-1">
            {undated.map(({ flag, severity }) => (
              <li key={flag.id} className="flex items-start gap-2 font-sans text-[12px] text-text-primary">
                <span aria-hidden="true" className={`w-[6px] h-[6px] rounded-full shrink-0 mt-1.5 ${dotColors[severity]}`} />
                <span>{severityLabels[severity]}: {flag.description}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
