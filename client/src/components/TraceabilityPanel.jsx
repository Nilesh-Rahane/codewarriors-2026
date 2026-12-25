import { useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  GitFork,
  History,
  Info,
  PencilLine,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { CLASSIFICATION_LABELS } from "../utils/analysisReview.js";
import {
  analyzeAllChangesImpact,
  analyzeChangeImpact,
  getActiveEvidenceMeta,
  getTraceabilitySummary,
} from "../utils/traceability.js";

const FILTER_OPTIONS = [
  { id: "all", label: "All" },
  { id: "edited", label: "Edited" },
  { id: "needs-review", label: "Needs Review" },
  { id: "unverified", label: "Unverified / Ambiguous" },
];

const EVIDENCE_PILL_STYLES = {
  verified: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
  ambiguous: "bg-amber-50 text-amber-800 ring-amber-200/80",
  unverified: "bg-rose-50 text-rose-700 ring-rose-200/80",
  missing: "bg-rose-50/70 text-rose-700 ring-rose-200/80",
  "user-clarification": "bg-lavender text-violet-dark ring-lavender-border",
};

const IMPACT_PILL_STYLES = {
  direct: "bg-violet/10 text-violet-dark ring-violet/25",
  indirect: "bg-sky-50 text-sky-800 ring-sky-200/80",
  unknown: "bg-slate-100 text-slate-700 ring-slate-200/80",
};

const ELEMENT_TYPE_LABELS = {
  deliverable: "Deliverable",
  question: "Question",
  requirement: "Requirement",
  "missing-decision": "Missing Decision",
  task: "Task",
  proposal: "Proposal Section",
  unknown: "Manual Review",
};

function formatRangeShort(evidenceMeta) {
  const meta = evidenceMeta?.meta;
  if (!meta || meta.start === null || meta.end === null) return "—";
  return `[${meta.start}–${meta.end}] · L${meta.lineStart}`;
}

export default function TraceabilityPanel({
  reviewItems = [],
  traceGraph = null,
  changeLog = [],
}) {
  const [filter, setFilter] = useState("all");
  const [logOpen, setLogOpen] = useState(false);

  const summary = useMemo(
    () => getTraceabilitySummary(reviewItems),
    [reviewItems]
  );

  const changedImpacts = useMemo(
    () => (traceGraph ? analyzeAllChangesImpact(reviewItems, traceGraph) : []),
    [reviewItems, traceGraph]
  );

  const rows = useMemo(() => {
    return reviewItems.map((item) => {
      const evidenceMeta = getActiveEvidenceMeta(item);
      const impacts = traceGraph ? analyzeChangeImpact(item, traceGraph) : [];
      const linkedCount = impacts.filter(
        (entry) => entry.impactType !== "unknown"
      ).length;
      const needsReview =
        item.isUserCorrected ||
        evidenceMeta.status === "ambiguous" ||
        evidenceMeta.status === "unverified" ||
        linkedCount === 0;

      return {
        item,
        evidenceMeta,
        impacts,
        linkedCount,
        needsReview,
      };
    });
  }, [reviewItems, traceGraph]);

  const filteredRows = useMemo(() => {
    if (filter === "edited") return rows.filter((r) => r.item.isUserCorrected);
    if (filter === "needs-review") return rows.filter((r) => r.needsReview);
    if (filter === "unverified") {
      return rows.filter(
        (r) =>
          r.evidenceMeta.status === "unverified" ||
          r.evidenceMeta.status === "ambiguous"
      );
    }
    return rows;
  }, [rows, filter]);

  if (reviewItems.length === 0) {
    return null;
  }

  const metricChips = [
    {
      label: "Total",
      value: summary.total,
      tone: "border-border-subtle bg-white text-midnight",
    },
    {
      label: "Verified",
      value: summary.verified,
      tone: "border-emerald-200/80 bg-emerald-50/70 text-emerald-800",
    },
    {
      label: "Repeated",
      value: summary.ambiguous,
      tone: "border-amber-200/80 bg-amber-50/70 text-amber-800",
    },
    {
      label: "Unverified",
      value: summary.unverified,
      tone: "border-rose-200/80 bg-rose-50/70 text-rose-800",
    },
    {
      label: "Missing",
      value: summary.missing,
      tone: "border-rose-200/60 bg-rose-50/40 text-rose-700",
    },
    {
      label: "User Edits",
      value: summary.userEdited,
      tone: "border-lavender-border bg-lavender/70 text-violet-dark",
    },
  ];

  return (
    <div id="traceability">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border-subtle pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet/10 text-violet ring-1 ring-inset ring-lavender-border">
            <GitFork className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-midnight">
              Requirement Traceability &amp; Change Impact
            </h3>
            <p className="text-[11px] text-slate-500">
              Deterministic links to the original submitted request — no AI
              guesswork
            </p>
          </div>
        </div>

        <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
          {summary.verified}/{summary.total} verbatim verified
        </span>
      </div>

      {/* Summary Coverage Strip */}
      <div className="mt-4 flex flex-wrap gap-2">
        {metricChips.map((chip) => (
          <span
            key={chip.label}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${chip.tone}`}
          >
            <span className="font-semibold tabular-nums">{chip.value}</span>
            <span className="opacity-85">{chip.label}</span>
          </span>
        ))}
        {summary.userClarifications > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-lavender-border bg-lavender/60 px-2.5 py-1 text-xs font-medium text-violet-dark">
            <span className="font-semibold tabular-nums">
              {summary.userClarifications}
            </span>
            <span className="opacity-85">User Clarifications</span>
          </span>
        )}
      </div>

      {/* Active Change Impact Analysis (when user modified classifications) */}
      {changedImpacts.length > 0 && (
        <div className="mt-4 rounded-xl border border-lavender-border bg-lavender/35 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PencilLine
                className="h-4 w-4 text-violet"
                aria-hidden="true"
              />
              <h4 className="text-xs font-semibold tracking-wide text-midnight uppercase">
                Change Impact Analysis ({changedImpacts.length}{" "}
                {changedImpacts.length === 1 ? "edit" : "edits"})
              </h4>
            </div>
            <span className="text-[11px] text-slate-600">
              Keyword-matched links always require manual review.
            </span>
          </div>

          <div className="mt-3 space-y-3">
            {changedImpacts.map(({ item, impacts }) => (
              <div
                key={item.id}
                className="rounded-lg border border-border-subtle bg-white p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-surface-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-border-subtle">
                    {item.traceId}
                  </span>
                  <span className="text-xs font-semibold text-midnight">
                    {item.text}
                  </span>
                  <span className="ml-auto rounded-full bg-lavender px-2 py-0.5 text-[10px] font-semibold text-violet-dark ring-1 ring-inset ring-lavender-border">
                    {CLASSIFICATION_LABELS[item.originalStatus]} →{" "}
                    {CLASSIFICATION_LABELS[item.status]}
                  </span>
                </div>

                <ul className="mt-2.5 space-y-1.5">
                  {impacts.map((impact) => (
                    <li
                      key={`${item.id}-${impact.elementType}-${impact.elementId}`}
                      className="flex flex-wrap items-start gap-2 rounded-md bg-surface/65 px-2.5 py-2 text-[11px]"
                    >
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${
                          IMPACT_PILL_STYLES[impact.impactType] ||
                          IMPACT_PILL_STYLES.unknown
                        }`}
                      >
                        {impact.impactType === "direct"
                          ? "Direct"
                          : impact.impactType === "indirect"
                            ? "Indirect"
                            : "Unknown"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="font-mono text-[10px] font-semibold text-slate-600">
                          {impact.elementTraceId}
                        </span>{" "}
                        <span className="text-slate-500">
                          ({ELEMENT_TYPE_LABELS[impact.elementType] ||
                            impact.elementType}
                          )
                        </span>{" "}
                        <span className="font-medium text-midnight">
                          {impact.elementLabel}
                        </span>
                        <p className="mt-0.5 text-slate-500">{impact.reason}</p>
                      </div>
                      {impact.requiresReview && (
                        <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200/80">
                          Review required
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible Change Log */}
      {changeLog.length > 0 && (
        <div className="mt-3 overflow-hidden rounded-xl border border-border-subtle bg-surface/40">
          <button
            type="button"
            onClick={() => setLogOpen((prev) => !prev)}
            aria-expanded={logOpen}
            aria-controls="review-change-log"
            className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-semibold text-midnight transition-colors hover:bg-surface-muted/70"
          >
            <span className="flex items-center gap-2">
              <History className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Change Log ({changeLog.length}{" "}
              {changeLog.length === 1 ? "event" : "events"})
            </span>
            {logOpen ? (
              <ChevronUp className="h-4 w-4 text-slate-500" aria-hidden="true" />
            ) : (
              <ChevronDown
                className="h-4 w-4 text-slate-500"
                aria-hidden="true"
              />
            )}
          </button>

          {logOpen && (
            <ol
              id="review-change-log"
              className="divide-y divide-border-subtle border-t border-border-subtle bg-white text-[11px]"
            >
              {[...changeLog].reverse().map((event) => (
                <li
                  key={event.id}
                  className="flex flex-wrap items-start justify-between gap-2 px-4 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-mono font-semibold text-slate-700">
                      #{event.revision} · {event.traceId}
                    </span>{" "}
                    <span className="text-midnight">{event.itemText}</span>
                    <span className="ml-2 font-medium text-violet-dark">
                      {CLASSIFICATION_LABELS[event.fromStatus]} →{" "}
                      {CLASSIFICATION_LABELS[event.toStatus]}
                    </span>
                    {event.note && (
                      <p className="mt-0.5 text-slate-500">
                        User clarification: {event.note}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-slate-400">
                    {event.changeType === "reverted-to-original"
                      ? "Reverted"
                      : "Reclassified"}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {/* Filter Chips */}
      <div
        className="mt-4 flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Filter traceability matrix"
      >
        {FILTER_OPTIONS.map((option) => {
          const isActive = filter === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setFilter(option.id)}
              aria-pressed={isActive}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                isActive
                  ? "bg-midnight text-white"
                  : "border border-border-subtle bg-white text-slate-600 hover:bg-surface-muted hover:text-midnight"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* Traceability Matrix */}
      <div className="mt-3">
        {filteredRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-subtle bg-surface/60 px-4 py-6 text-center text-xs text-slate-500">
            No requirements match the selected filter.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto rounded-xl border border-border-subtle bg-white md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface/70 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">ID</th>
                    <th className="px-4 py-2.5">Requirement &amp; Status</th>
                    <th className="px-4 py-2.5">Source Evidence</th>
                    <th className="px-4 py-2.5">Linked Elements</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filteredRows.map(({ item, evidenceMeta, linkedCount }) => {
                    const pillStyle =
                      EVIDENCE_PILL_STYLES[evidenceMeta.status] ||
                      EVIDENCE_PILL_STYLES.unverified;
                    const EvidenceIcon =
                      evidenceMeta.status === "verified"
                        ? ShieldCheck
                        : evidenceMeta.status === "ambiguous"
                          ? AlertCircle
                          : evidenceMeta.status === "user-clarification"
                            ? PencilLine
                            : ShieldAlert;

                    return (
                      <tr key={item.id} className="align-top hover:bg-surface/40">
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-md bg-surface-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-border-subtle">
                            {item.traceId}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium leading-snug text-midnight">
                            {item.text}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                            <span>
                              Status:{" "}
                              <span className="font-semibold text-slate-700">
                                {CLASSIFICATION_LABELS[item.status]}
                              </span>
                            </span>
                            {item.isUserCorrected && (
                              <span className="rounded-full bg-lavender px-2 py-0.5 text-[10px] font-medium text-violet-dark ring-1 ring-inset ring-lavender-border">
                                Edited (AI:{" "}
                                {CLASSIFICATION_LABELS[item.originalStatus]})
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${pillStyle}`}
                          >
                            <EvidenceIcon
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                            {evidenceMeta.label}
                          </span>
                          <p className="mt-1 font-mono text-[10px] text-slate-500">
                            {formatRangeShort(evidenceMeta)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          {linkedCount > 0 ? (
                            <span className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-800 ring-1 ring-inset ring-sky-200/80 tabular-nums">
                              {linkedCount}{" "}
                              {linkedCount === 1 ? "linked item" : "linked items"}
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200/80">
                              Unknown · Review
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <ul className="space-y-2.5 md:hidden">
              {filteredRows.map(({ item, evidenceMeta, linkedCount }) => {
                const pillStyle =
                  EVIDENCE_PILL_STYLES[evidenceMeta.status] ||
                  EVIDENCE_PILL_STYLES.unverified;
                return (
                  <li
                    key={item.id}
                    className="rounded-xl border border-border-subtle bg-white p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-md bg-surface-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-border-subtle">
                        {item.traceId}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset ${pillStyle}`}
                      >
                        {evidenceMeta.label}
                      </span>
                    </div>
                    <p className="mt-2 font-medium text-midnight">{item.text}</p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>
                        {CLASSIFICATION_LABELS[item.status]}
                        {item.isUserCorrected
                          ? ` (AI: ${CLASSIFICATION_LABELS[item.originalStatus]})`
                          : ""}
                      </span>
                      <span className="font-mono text-[10px]">
                        {formatRangeShort(evidenceMeta)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-600">
                      {linkedCount > 0
                        ? `${linkedCount} linked downstream ${
                            linkedCount === 1 ? "item" : "items"
                          }`
                        : "Unknown — review downstream links manually"}
                    </p>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      {/* Subtle forward-compatibility note for upcoming Round 3 modules */}
      <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        <span>
          {traceGraph?.tasks?.length > 0 ? (
            <>
              Stable IDs (<span className="font-mono">REQ-*</span>,{" "}
              <span className="font-mono">DEC-*</span>,{" "}
              <span className="font-mono">DEL-*</span>,{" "}
              <span className="font-mono">Q-*</span>) are actively linked to{" "}
              <span className="font-semibold text-slate-700 tabular-nums">
                {traceGraph.tasks.length}
              </span>{" "}
              estimation <span className="font-mono">TASK-*</span>{" "}
              {traceGraph.tasks.length === 1 ? "item" : "items"} below and ready
              for upcoming Proposal / SOW generation.
            </>
          ) : (
            <>
              Stable IDs (<span className="font-mono">REQ-*</span>,{" "}
              <span className="font-mono">DEC-*</span>,{" "}
              <span className="font-mono">DEL-*</span>,{" "}
              <span className="font-mono">Q-*</span>) remain fixed across edits
              and connect directly into Project Estimation (
              <span className="font-mono">TASK-*</span>) and upcoming Proposal /
              SOW modules.
            </>
          )}
        </span>
      </p>
    </div>
  );
}
