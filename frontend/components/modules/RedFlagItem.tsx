"use client";

import * as React from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "@/contexts/ToastContext";
import { reportAnalysisError } from "@/lib/api/feedback";
import { FilingChangeDetail, NewsSourceDetail } from "./FlagSources";
import { flagVerification } from "@/lib/utils/redFlag";
import type { RedFlag } from "@/types/analysis";

export type Severity = "severe" | "high" | "moderate";

export interface EvidenceRow {
  label: string;
  value: string;
}

interface RedFlagItemProps {
  severity: Severity;
  date: string;
  description: string;
  type: string;
  loading?: boolean;
  evidence?: EvidenceRow[];
  analysisId?: string;
  flagId?: string;
  /** Source detail: filing values or news origin. */
  flag?: RedFlag;
}

export function RedFlagItem({
  severity,
  date,
  description,
  type,
  loading,
  evidence = [],
  analysisId,
  flagId,
  flag,
}: RedFlagItemProps) {
  const { showToast } = useToast();
  const [expanded, setExpanded] = React.useState(false);
  const [reportOpen, setReportOpen] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const detailId = React.useId();

  if (loading) {
    return (
      <div className="flex items-center w-full py-3 border-b border-border">
        <Skeleton className="w-2 h-2 rounded-full mr-4" />
        <Skeleton className="w-[80px] h-4 mr-4" />
        <Skeleton className="flex-1 h-4 mr-4" />
        <Skeleton className="w-[80px] h-5 rounded-[4px]" />
      </div>
    );
  }

  const dotColors = {
    severe: "bg-risk-severe",
    high: "bg-risk-high",
    moderate: "bg-risk-moderate",
  };

  const verification = flag ? flagVerification(flag) : null;
  const isNews = flag?.flag_type === "governance";
  const isFiling = flag?.flag_type === "restatement" || flag?.flag_type === "filing_difference";
  const rows = flag?.news_source
    ? evidence.filter((row) => row.label !== "Source" && row.label !== "AI Characterization")
    : evidence;
  // A missing source is shown as missing, so news and filing flags always open.
  const hasEvidence = rows.length > 0 || !!flag?.filing_change || isNews || isFiling;
  // Names the flag in each control, so repeated buttons can be told apart.
  const name = `${type}, ${date}: ${description.slice(0, 80)}`;
  const canReport = !!analysisId;

  const handleSubmit = async () => {
    if (!analysisId || !message.trim()) return;
    setSubmitting(true);
    try {
      await reportAnalysisError({
        analysis_id: analysisId,
        flag_id: flagId,
        message: message.trim(),
      });
      showToast("Feedback received. Thank you.", "success");
      setReportOpen(false);
      setMessage("");
    } catch {
      showToast("Failed to submit feedback. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="border-b border-border print-card">
        <div className="flex flex-wrap items-center w-full gap-x-3 gap-y-1 py-3">
          <div className={`w-2 h-2 rounded-full shrink-0 ${dotColors[severity]}`} />
          <div className="font-mono text-[12px] text-text-secondary w-[80px] shrink-0">
            {date}
          </div>
          <div className="font-sans text-[14px] text-text-primary flex-1 min-w-[160px] [overflow-wrap:anywhere]">
            {description}
          </div>
          <div className="min-w-0 max-w-full sm:shrink-0 flex flex-wrap items-center gap-2">
            {verification === "unverified" && <Badge risk="analyzing">Unverified</Badge>}
            <Badge risk="flagged" className="min-w-0 max-w-full [overflow-wrap:anywhere]">{type}</Badge>
            {hasEvidence && (
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={detailId}
                aria-label={`${expanded ? "Hide evidence" : "Evidence"} for ${name}`}
                onClick={() => setExpanded((v) => !v)}
                className="font-sans text-[12px] font-medium text-navy underline underline-offset-2 min-h-[32px] px-1"
              >
                {expanded ? "Hide evidence" : "Evidence"}
              </button>
            )}
          </div>
        </div>

        {hasEvidence && (
          <div id={detailId} className={`flex-col gap-2 pb-3 pl-5 ${expanded ? "flex" : "hidden print:flex"}`}>
            {flag?.filing_change ? (
              <FilingChangeDetail change={flag.filing_change} />
            ) : isFiling ? (
              <p className="font-sans text-[12px] text-text-secondary">
                Original and later values were not recorded separately for this run.
              </p>
            ) : null}
            {flag?.news_source ? (
              <NewsSourceDetail source={flag.news_source} />
            ) : isNews ? (
              <p className="font-sans text-[12px] text-text-secondary">
                Unverified. No publisher, quote or source link was recorded.
              </p>
            ) : null}
            {rows.map((row) => (
              <div key={row.label} className="flex justify-between gap-3 max-w-[320px]">
                <span className="font-sans text-[12px] text-text-secondary">{row.label}</span>
                <span className="font-mono text-[12px] text-text-primary">{row.value}</span>
              </div>
            ))}
          </div>
        )}

        {canReport && (
          <div className="pb-2 pl-5">
            <button
              type="button"
              aria-label={`Report an issue with ${name}`}
              onClick={() => setReportOpen(true)}
              className="font-sans text-[11px] text-text-secondary hover:text-text-primary underline underline-offset-2 transition-colors"
            >
              Report an issue
            </button>
          </div>
        )}
      </div>

      <Modal
        isOpen={reportOpen}
        onClose={() => { setReportOpen(false); setMessage(""); }}
        title="Report an issue"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => { setReportOpen(false); setMessage(""); }}
              className="font-sans text-[13px] text-text-secondary hover:text-text-primary transition-colors"
            >
              Cancel
            </button>
            <Button
              variant="primary"
              onClick={handleSubmit}
              isLoading={submitting}
              loadingText="Sending..."
              disabled={!message.trim() || submitting}
            >
              Submit
            </Button>
          </>
        }
      >
        <p className="font-sans text-[13px] text-text-secondary mb-4">
          Describe the issue with this flag — e.g. it appears incorrect, outdated, or misleading.
        </p>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={1000}
          rows={4}
          placeholder="Describe the issue..."
          className="w-full px-3 py-2 font-sans text-[14px] text-text-primary placeholder:text-text-secondary bg-white border border-border rounded-[6px] outline-none focus:border-[#1C3558] resize-none transition-colors"
        />
        <div className="font-sans text-[11px] text-text-secondary text-right mt-1">
          {message.length}/1000
        </div>
      </Modal>
    </>
  );
}
