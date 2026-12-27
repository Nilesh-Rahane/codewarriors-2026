import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileEdit,
  FileText,
  GitBranch,
  ListChecks,
  MessageSquareText,
  PencilLine,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import {
  countUserCorrections,
  groupReviewItems,
  hasChecklistChanges,
} from "../utils/analysisReview.js";
import { analyzeChangeImpact } from "../utils/traceability.js";
import ReviewItemCard, { PriorityBadge } from "./ReviewItemCard.jsx";
import TraceabilityPanel from "./TraceabilityPanel.jsx";
import EstimationPanel from "./EstimationPanel.jsx";
import ProposalPanel from "./ProposalPanel.jsx";

function EmptyState({ message }) {
  return (
    <div className="rounded-xl border border-dashed border-border-subtle bg-surface/60 px-4 py-6 text-center text-xs leading-relaxed text-slate-500">
      {message}
    </div>
  );
}

function SectionHeader({
  icon: Icon,
  iconClass,
  title,
  count,
  countLabel,
  action = null,
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border-subtle pb-3.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${iconClass}`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-midnight">
          {title}
        </h3>
        <span className="shrink-0 whitespace-nowrap rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
          {countLabel ?? `${count} ${count === 1 ? "item" : "items"}`}
        </span>
      </div>
      {action}
    </div>
  );
}

function CopyButton({
  label,
  copied,
  disabled = false,
  onClick,
  variant = "secondary",
}) {
  const styles =
    variant === "primary"
      ? "bg-midnight text-white hover:bg-midnight-soft disabled:bg-slate-200 disabled:text-slate-500"
      : "border border-border-subtle bg-white text-slate-700 hover:bg-surface-muted hover:text-midnight disabled:opacity-45 disabled:hover:bg-white disabled:hover:text-slate-700";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all active:scale-[0.98] disabled:cursor-not-allowed ${styles}`}
    >
      {copied ? (
        <>
          <Check
            className={`h-3.5 w-3.5 ${
              variant === "primary" ? "text-emerald-400" : "text-emerald-600"
            }`}
            aria-hidden="true"
          />
          Copied
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </>
      )}
    </button>
  );
}

export default function AnalysisResults({
  result,
  submittedRequest = "",
  reviewItems = [],
  deliverables = [],
  questions = [],
  traceGraph = null,
  changeLog = [],
  estimate = null,
  estimateStatus = "idle",
  estimateError = null,
  estimateIsStale = false,
  onGenerateEstimate,
  proposal = null,
  proposalStatus = "idle",
  proposalError = null,
  proposalIsStale = false,
  editableProposalSections = {},
  originalProposalSections = {},
  onChangeProposalSection,
  onResetProposalSection,
  onResetAllProposalEdits,
  onGenerateProposal,
  onCopyProposal,
  draftBrief,
  checkedDeliverables = {},
  onChangeDraftBrief,
  onResetDraftBrief,
  onMoveClassification,
  onRestoreAiClassifications,
  onToggleDeliverable,
  onCopyBrief,
  onCopyChecklist,
  onCopyQuestions,
  sectionRef,
}) {
  const [copiedMap, setCopiedMap] = useState({
    brief: false,
    checklist: false,
    questions: false,
  });
  const [sourceOpen, setSourceOpen] = useState(true);
  const copyTimersRef = useRef({});

  useEffect(() => {
    Object.values(copyTimersRef.current).forEach((timerId) =>
      window.clearTimeout(timerId)
    );
    copyTimersRef.current = {};
    setCopiedMap({ brief: false, checklist: false, questions: false });
    setSourceOpen(true);
  }, [result]);

  useEffect(() => {
    const timers = copyTimersRef.current;
    return () => {
      Object.values(timers).forEach((timerId) => window.clearTimeout(timerId));
    };
  }, []);

  const impactsById = useMemo(() => {
    if (!traceGraph) return {};
    const map = {};
    for (const item of reviewItems) {
      map[item.id] = analyzeChangeImpact(item, traceGraph);
    }
    return map;
  }, [reviewItems, traceGraph]);

  if (!result) return null;

  const effectiveQuestions =
    questions.length > 0
      ? questions
      : (result.clientQuestions || []).map((entry, idx) => ({
          id: `question-${idx}`,
          traceId: `Q-${idx + 1}`,
          question: entry.question,
          priority: entry.priority || "Medium",
          reason: entry.reason || "",
        }));

  const grouped = groupReviewItems(reviewItems);
  const correctionCount = countUserCorrections(reviewItems);
  const checklistChanged = hasChecklistChanges(
    deliverables,
    checkedDeliverables
  );
  const canRestoreAi = correctionCount > 0 || checklistChanged;

  const isBriefEdited = draftBrief !== result.draftBrief;
  const isBriefEmpty = draftBrief.trim().length === 0;
  const completedCount = deliverables.filter((d) =>
    Boolean(checkedDeliverables[d.id])
  ).length;
  const totalDeliverables = deliverables.length;
  const totalQuestions = effectiveQuestions.length;

  const summaryMetrics = [
    {
      label: "Confirmed",
      value: grouped.confirmed.length,
      tone: "border-emerald-200/80 bg-emerald-50/60 text-emerald-800",
    },
    {
      label: "Unclear",
      value: grouped.unclear.length,
      tone: "border-amber-200/80 bg-amber-50/60 text-amber-800",
    },
    {
      label: "Missing",
      value: grouped.missing.length,
      tone: "border-rose-200/80 bg-rose-50/60 text-rose-800",
    },
    {
      label: "Deliverables",
      value: totalDeliverables,
      tone: "border-lavender-border bg-lavender/70 text-violet-dark",
    },
    {
      label: "Questions",
      value: totalQuestions,
      tone: "border-sky-200/80 bg-sky-50/60 text-sky-800",
    },
  ];

  const handleCopyAction = async (key, handler) => {
    const ok = await handler();
    if (!ok) return;

    if (copyTimersRef.current[key]) {
      window.clearTimeout(copyTimersRef.current[key]);
    }
    setCopiedMap((prev) => ({ ...prev, [key]: true }));
    copyTimersRef.current[key] = window.setTimeout(() => {
      setCopiedMap((prev) => ({ ...prev, [key]: false }));
      delete copyTimersRef.current[key];
    }, 2200);
  };

  return (
    <section
      id="results"
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby="results-heading"
      className="border-b border-border-subtle bg-white py-16 outline-none sm:py-20"
    >
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-2xl border border-border-subtle bg-white shadow-[var(--shadow-workspace)]">
          {/* Top Live Result Header */}
          <div className="border-b border-border-subtle bg-surface/65 px-5 py-4 sm:px-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                  <Sparkles
                    className="h-3.5 w-3.5 text-emerald-600"
                    aria-hidden="true"
                  />
                  Live Analysis Result
                </span>
                {correctionCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-lavender-border bg-lavender px-2.5 py-1 text-[11px] font-semibold text-violet-dark tabular-nums">
                    <PencilLine
                      className="h-3 w-3 text-violet"
                      aria-hidden="true"
                    />
                    {correctionCount}{" "}
                    {correctionCount === 1 ? "edit" : "edits"} by you
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {summaryMetrics.map((metric) => (
                  <span
                    key={metric.label}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${metric.tone}`}
                  >
                    <span className="font-semibold tabular-nums">
                      {metric.value}
                    </span>
                    <span className="opacity-85">{metric.label}</span>
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2
                  id="results-heading"
                  className="text-2xl font-bold tracking-[-0.025em] text-midnight sm:text-3xl"
                >
                  {result.projectTitle}
                </h2>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-[15px]">
                  {result.summary}
                </p>
              </div>

              {canRestoreAi && (
                <button
                  type="button"
                  onClick={onRestoreAiClassifications}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border-subtle bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-surface-muted hover:text-midnight"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Restore AI Classifications
                </button>
              )}
            </div>
          </div>

          <div className="space-y-8 p-5 sm:p-7">
            {/* A. Original Submitted Request Snapshot */}
            <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface/50">
              <button
                type="button"
                onClick={() => setSourceOpen((prev) => !prev)}
                aria-expanded={sourceOpen}
                aria-controls="original-request-snapshot"
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted/70"
              >
                <span className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide text-midnight uppercase">
                  <FileText
                    className="h-3.5 w-3.5 shrink-0 text-slate-500"
                    aria-hidden="true"
                  />
                  <span>Original Submitted Request</span>
                  <span className="whitespace-nowrap rounded-md bg-white px-2 py-0.5 text-[11px] font-medium tracking-normal text-slate-500 normal-case ring-1 ring-border-subtle tabular-nums">
                    {submittedRequest.length.toLocaleString()} chars · read-only
                    snapshot
                  </span>
                </span>
                {sourceOpen ? (
                  <ChevronUp
                    className="h-4 w-4 shrink-0 text-slate-500"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-slate-500"
                    aria-hidden="true"
                  />
                )}
              </button>

              {sourceOpen && (
                <div
                  id="original-request-snapshot"
                  className="border-t border-border-subtle bg-white px-4 py-3.5"
                >
                  <p className="max-h-56 overflow-y-auto whitespace-pre-wrap text-[13px] leading-relaxed text-slate-700">
                    {submittedRequest}
                  </p>
                  <p className="mt-2.5 text-[11px] text-slate-500">
                    Exact wording captured when this analysis ran. Editing the
                    Workspace input above does not change this snapshot.
                  </p>
                </div>
              )}
            </div>

            {/* 1. Confirmed Requirements */}
            <div>
              <SectionHeader
                icon={CheckCircle2}
                iconClass="bg-emerald-50 text-emerald-600 ring-emerald-200/70"
                title="Confirmed Requirements"
                count={grouped.confirmed.length}
              />
              <div className="mt-4 space-y-3">
                {grouped.confirmed.length === 0 ? (
                  <EmptyState message="No explicitly confirmed requirements are currently in this section. Review Unclear Requirements and Missing Decisions below." />
                ) : (
                  grouped.confirmed.map((item) => (
                    <ReviewItemCard
                      key={item.id}
                      item={item}
                      impacts={impactsById[item.id] || []}
                      onMoveClassification={onMoveClassification}
                    />
                  ))
                )}
              </div>
            </div>

            {/* 2. Unclear Requirements */}
            <div>
              <SectionHeader
                icon={AlertTriangle}
                iconClass="bg-amber-50 text-amber-600 ring-amber-200/70"
                title="Unclear Requirements"
                count={grouped.unclear.length}
              />
              <div className="mt-4 space-y-3">
                {grouped.unclear.length === 0 ? (
                  <EmptyState message="No ambiguous or vague statements are currently flagged in this section." />
                ) : (
                  grouped.unclear.map((item) => (
                    <ReviewItemCard
                      key={item.id}
                      item={item}
                      impacts={impactsById[item.id] || []}
                      onMoveClassification={onMoveClassification}
                    />
                  ))
                )}
              </div>
            </div>

            {/* 3. Missing Decisions */}
            <div>
              <SectionHeader
                icon={GitBranch}
                iconClass="bg-rose-50 text-rose-600 ring-rose-200/70"
                title="Missing Decisions"
                count={grouped.missing.length}
              />
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {grouped.missing.length === 0 ? (
                  <div className="sm:col-span-2">
                    <EmptyState message="No missing decisions are currently listed in this section." />
                  </div>
                ) : (
                  grouped.missing.map((item) => (
                    <ReviewItemCard
                      key={item.id}
                      item={item}
                      impacts={impactsById[item.id] || []}
                      onMoveClassification={onMoveClassification}
                    />
                  ))
                )}
              </div>
            </div>

            {/* 4. Deliverables Checklist & 5. Client Questions */}
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <SectionHeader
                  icon={ListChecks}
                  iconClass="bg-lavender text-violet ring-lavender-border"
                  title="Deliverables Checklist"
                  count={totalDeliverables}
                  countLabel={
                    totalDeliverables > 0
                      ? `${completedCount} of ${totalDeliverables} checked`
                      : "0 items"
                  }
                  action={
                    <CopyButton
                      label="Copy Checklist"
                      copied={copiedMap.checklist}
                      disabled={totalDeliverables === 0}
                      onClick={() =>
                        handleCopyAction("checklist", onCopyChecklist)
                      }
                    />
                  }
                />
                <div className="mt-4">
                  {totalDeliverables === 0 ? (
                    <EmptyState message="No concrete deliverables were identified yet. Clarify confirmed scope first." />
                  ) : (
                    <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-white">
                      {deliverables.map((deliverable) => {
                        const isChecked = Boolean(
                          checkedDeliverables[deliverable.id]
                        );
                        const checkboxId = `deliverable-${deliverable.id}`;
                        return (
                          <li key={deliverable.id}>
                            <label
                              htmlFor={checkboxId}
                              className="flex cursor-pointer items-start gap-3 px-4 py-3 text-sm transition-colors hover:bg-surface/60"
                            >
                              <input
                                id={checkboxId}
                                type="checkbox"
                                checked={isChecked}
                                onChange={() =>
                                  onToggleDeliverable(deliverable.id)
                                }
                                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-violet accent-violet focus:ring-2 focus:ring-violet/30"
                              />
                              <span className="min-w-0 flex-1">
                                {deliverable.traceId && (
                                  <span className="mr-1.5 inline-flex items-center rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 ring-1 ring-inset ring-border-subtle">
                                    {deliverable.traceId}
                                  </span>
                                )}
                                <span
                                  className={`leading-snug transition-colors ${
                                    isChecked
                                      ? "text-slate-400 line-through"
                                      : "font-medium text-midnight"
                                  }`}
                                >
                                  {deliverable.item}
                                </span>
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7">
                <SectionHeader
                  icon={MessageSquareText}
                  iconClass="bg-sky-50 text-sky-600 ring-sky-200/70"
                  title="Questions to Ask the Client"
                  count={totalQuestions}
                  action={
                    <CopyButton
                      label="Copy Questions"
                      copied={copiedMap.questions}
                      disabled={totalQuestions === 0}
                      onClick={() =>
                        handleCopyAction("questions", onCopyQuestions)
                      }
                    />
                  }
                />
                <div className="mt-4">
                  {totalQuestions === 0 ? (
                    <EmptyState message="No follow-up client questions were generated for this request." />
                  ) : (
                    <ol className="space-y-3">
                      {effectiveQuestions.map((item, idx) => (
                        <li
                          key={item.id}
                          className="flex items-start gap-3 rounded-xl border border-border-subtle bg-surface/40 p-4"
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-semibold text-sky-800 tabular-nums">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <p className="text-sm font-medium leading-snug text-midnight">
                                {item.traceId && (
                                  <span className="mr-1.5 inline-flex items-center rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 ring-1 ring-inset ring-border-subtle">
                                    {item.traceId}
                                  </span>
                                )}
                                {item.question}
                              </p>
                              <PriorityBadge value={item.priority} />
                            </div>
                            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                              <span className="font-medium text-slate-700">
                                Why it matters:{" "}
                              </span>
                              {item.reason}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            </div>

            {/* 6. Requirement Traceability & Deterministic Change Impact */}
            <TraceabilityPanel
              reviewItems={reviewItems}
              traceGraph={traceGraph}
              changeLog={changeLog}
            />

            {/* 7. AI Project Estimation Engine */}
            <EstimationPanel
              estimate={estimate}
              status={estimateStatus}
              error={estimateError}
              isStale={estimateIsStale}
              hasSourceItems={reviewItems.length > 0 || deliverables.length > 0}
              onGenerate={onGenerateEstimate}
            />

            {/* 8. AI Proposal & Scope Generator */}
            <ProposalPanel
              proposal={proposal}
              status={proposalStatus}
              error={proposalError}
              isStale={proposalIsStale}
              hasSourceItems={reviewItems.length > 0 || deliverables.length > 0}
              editableSections={editableProposalSections}
              originalSections={originalProposalSections}
              onChangeSection={onChangeProposalSection}
              onResetSection={onResetProposalSection}
              onResetAllEdits={onResetAllProposalEdits}
              onGenerate={onGenerateProposal}
              onCopyProposal={onCopyProposal}
            />

            {/* 9. Editable Draft Project Brief */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-200/70">
                    <FileEdit className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-midnight">
                    Draft Project Brief
                  </h3>
                  {isBriefEdited && (
                    <span className="rounded-full bg-lavender px-2 py-0.5 text-[11px] font-medium text-violet-dark ring-1 ring-inset ring-lavender-border">
                      Edited
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isBriefEdited && (
                    <button
                      type="button"
                      onClick={onResetDraftBrief}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-surface-muted hover:text-midnight"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset Draft
                    </button>
                  )}
                  <CopyButton
                    label="Copy Brief"
                    copied={copiedMap.brief}
                    disabled={isBriefEmpty}
                    onClick={() => handleCopyAction("brief", onCopyBrief)}
                    variant="primary"
                  />
                </div>
              </div>

              <div className="mt-4">
                <label htmlFor="draft-brief-editor" className="sr-only">
                  Editable draft project brief
                </label>
                <textarea
                  id="draft-brief-editor"
                  aria-label="Editable draft project brief"
                  value={draftBrief}
                  onChange={(e) => onChangeDraftBrief(e.target.value)}
                  rows={10}
                  className="w-full resize-y rounded-xl border border-border-subtle bg-surface/40 px-4 py-3.5 font-mono text-[13px] leading-relaxed text-midnight transition-all hover:border-slate-300 focus:border-violet focus:bg-white focus:ring-4 focus:ring-violet/12 focus:outline-none"
                />
                <p className="mt-2 text-xs text-slate-500">
                  Edits are local to this draft and never modify the original API
                  response. Unresolved items are marked{" "}
                  <span className="font-medium text-slate-700">
                    To be confirmed
                  </span>
                  .
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
