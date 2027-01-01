"use client";

import * as React from "react";
import { useEffect, useState } from "react";
import { Skeleton } from "../ui/Skeleton";
import { useReducedMotion } from "@/lib/hooks/useReducedMotion";
import type { RiskLevelId } from "@/types/analysis";

interface IntegrityGaugeProps {
  /** null = no score. No number is shown, never 0. */
  score: number | null;
  /** The backend's verdict and band. The gauge never derives them from the number. */
  verdict: string;
  riskLevel: RiskLevelId | null;
  limited?: boolean;
  lastAnalyzed: string;
  loading?: boolean;
  startAnimation?: boolean;
}

const RISK_STYLES: Record<RiskLevelId, { color: string; stroke: string }> = {
  severe: { color: "text-risk-severe", stroke: "stroke-risk-severe" },
  high: { color: "text-risk-high", stroke: "stroke-risk-high" },
  moderate: { color: "text-risk-moderate", stroke: "stroke-risk-moderate" },
  low: { color: "text-navy", stroke: "stroke-navy" },
  strong: { color: "text-risk-strong", stroke: "stroke-risk-strong" },
};

const MUTED_STYLE = { color: "text-text-secondary", stroke: "stroke-text-secondary" };

export function gaugeArc(progress: number, radius: number) {
  const circumference = 2 * Math.PI * radius;
  const trackLength = circumference * 0.75;
  const clampedProgress = Math.min(100, Math.max(0, progress));
  const drawn = trackLength * (clampedProgress / 100);

  return {
    trackDasharray: `${trackLength} ${circumference * 0.25}`,
    fillDasharray: `${drawn} ${circumference}`,
  };
}

export function IntegrityScoreGauge({ score, verdict, riskLevel, limited = false, lastAnalyzed, loading, startAnimation = true }: IntegrityGaugeProps) {
  const [currentScore, setCurrentScore] = useState(0);
  const [isDone, setIsDone] = useState(false);
  const [arcProgress, setArcProgress] = useState(0);
  const reducedMotion = useReducedMotion();
  const target = score ?? 0;

  useEffect(() => {
    if (!startAnimation) {
      setCurrentScore(0);
      setArcProgress(0);
      setIsDone(false);
      return;
    }

    if (reducedMotion) {
      setCurrentScore(target);
      setArcProgress(target);
      setIsDone(true);
      return;
    }

    const duration = 700;
    const startTime = performance.now();
    let req: number;

    const animate = (time: number) => {
      const elapsed = time - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      // --ease-out: cubic-bezier(0.0, 0.0, 0.2, 1.0) approximation (easeOutCirc / easeOutCubic)
      const easeOut = 1 - Math.pow(1 - progress, 3);
      
      setCurrentScore(Math.floor(easeOut * target * 10) / 10);
      setArcProgress(easeOut * target);

      if (progress < 1) {
        req = requestAnimationFrame(animate);
      } else {
        setCurrentScore(target);
        setArcProgress(target);
        setTimeout(() => setIsDone(true), 50); // 50ms delay for text fade in
      }
    };

    req = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(req);
  }, [target, startAnimation, reducedMotion]);

  const risk = limited || !riskLevel ? MUTED_STYLE : RISK_STYLES[riskLevel];
  const label = limited ? "Limited Data" : verdict;
  const hasScore = score !== null;

  if (loading) {
    return (
      <div className="flex flex-col items-center">
        <div className="relative w-[140px] h-[140px] md:w-[200px] md:h-[200px] flex items-center justify-center mb-4">
          <Skeleton className="absolute w-full h-full rounded-full opacity-30" />
          <Skeleton className="w-[80px] h-[60px]" />
        </div>
        <Skeleton className="w-[120px] h-[16px]" />
      </div>
    );
  }

  const radius = 90;
  const { trackDasharray, fillDasharray } = gaugeArc(arcProgress, radius);

  return (
    <div
      className="flex flex-col items-center"
      // A meter needs a value; without a score this is a plain labelled group.
      role={hasScore ? "meter" : "group"}
      aria-valuemin={hasScore ? 0 : undefined}
      aria-valuemax={hasScore ? 100 : undefined}
      aria-valuenow={hasScore ? score : undefined}
      aria-valuetext={hasScore ? `${label}. ${score.toFixed(1)} out of 100` : undefined}
      aria-label="Corporate Integrity Score"
    >
      {limited && (
        <div className="font-sans text-[13px] font-semibold uppercase tracking-[0.07em] text-text-secondary mb-3">
          Limited Data
        </div>
      )}
      <div className="relative w-[140px] h-[140px] md:w-[200px] md:h-[200px] flex items-center justify-center">
        <svg
          aria-hidden="true"
          className="absolute top-0 left-0 w-full h-full rotate-[135deg]"
          viewBox="0 0 200 200"
        >
          {/* Background Arc */}
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            className="stroke-[#E3DFD8]"
            strokeWidth="8"
            strokeDasharray={trackDasharray}
            strokeDashoffset={0}
            strokeLinecap="round"
          />
          {/* Foreground Arc */}
          {hasScore && startAnimation && arcProgress > 0 && (
            <circle
              cx="100"
              cy="100"
              r={radius}
              fill="none"
              className={risk.stroke}
              strokeWidth="8"
              strokeDasharray={fillDasharray}
              strokeDashoffset={0}
              strokeLinecap="round"
            />
          )}
        </svg>

        <div className="flex flex-col items-center justify-center z-10 -translate-y-1 md:translate-y-0">
          {hasScore ? (
            <>
              <div aria-hidden="true" className={`font-mono text-[36px] md:text-[48px] font-bold leading-none ${risk.color}`}>
                {currentScore.toFixed(1)}
              </div>
              <div aria-hidden="true" className="font-mono text-[14px] md:text-[18px] leading-tight text-text-secondary mt-1">
                /100
              </div>
            </>
          ) : (
            <div className="font-sans text-[13px] text-text-secondary">No score</div>
          )}

          {!limited && (
            <div
              className={`font-sans text-[10px] md:text-[11px] leading-4 font-medium uppercase tracking-[0.07em] mt-1 md:mt-3 ${risk.color}`}
              style={{
                opacity: isDone ? 1 : 0,
                transition: "opacity var(--duration-fast) var(--ease-out)"
              }}
            >
              {label}
            </div>
          )}
        </div>
      </div>

      <div className="font-sans text-[12px] text-text-secondary mt-6 md:mt-8">
        Last analyzed: {lastAnalyzed}
      </div>
    </div>
  );
}
