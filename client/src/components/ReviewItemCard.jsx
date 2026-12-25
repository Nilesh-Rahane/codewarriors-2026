import { useState } from "react";
import {
  AlertCircle,
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  GitFork,
  HelpCircle,
  MapPin,
  PencilLine,
  Quote,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  CLASSIFICATION_LABELS,
  CLASSIFICATION_STATUSES,
  getVisibleEvidence,
  requiresClarificationNote,
} from "../utils/analysisReview.js";
import { getActiveEvidenceMeta } from "../utils/traceability.js";

const PRIORITY_STYLES = {
  High: "bg-rose-50 text-rose-700 ring-rose-200/80",
  Medium: "bg-amber-50 text-amber-800 ring-amber-200/80",
  Low: "bg-slate-100 text-slate-700 ring-slate-200/80",
};

const SECTION_CARD_STYLES = {
  confirmed: {
    card: "border-border-subtle bg-white hover:border-emerald-200",
    quoteWrap: "border-emerald-400 bg-emerald-50/45 text-emerald-950",
    quoteIcon: "text-emerald-600",
  },
  unclear: {
    card: "border-amber-200/75 bg-amber-50/25",
    quoteWrap: "border-amber-400 bg-white text-slate-700",
    quoteIcon: "text-amber-600",
  },
  missing: {
    card: "border-rose-200/70 bg-rose-50/25",
    quoteWrap: "",
    quoteIcon: "",
  },
};

const EVIDENCE_BADGE_STYLES = {
  verified: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
  ambiguous: "bg-amber-50 text-amber-800 ring-amber-200/80",
  unverified: "bg-rose-50 text-rose-700 ring-rose-200/80",
  missing: "bg-white text-rose-700 ring-rose-200/90",
  "user-clarification": "bg-lavender text-violet-dark ring-lavender-border",
};

const IMPACT_BADGE_STYLES = {
  direct: "bg-violet/10 text-violet-dark ring-violet/25",
  indirect: "bg-sky-50 text-sky-800 ring-sky-200/80",
  unknown: "bg-slate-100 text-slate-700 ring-slate-200/80",
};

const ELEMENT_TYPE_LABELS = {
  deliverable: "Deliverable",
  question: "Client Question",
  requirement: "Requirement",
  "missing-decision": "Missing Decision",
  task: "Task",
  proposal: "Proposal Section",
  unknown: "Manual Review",
};

export function PriorityBadge({ value, prefix = "" }) {
  if (!value) return null;
  const style = PRIORITY_STYLES[value] || PRIORITY_STYLES.Medium;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${style}`}
    >
      {prefix ? `${prefix}: ${value}` : value}
    </span>
  );
}

function EvidenceBadge({ evidenceMeta }) {
  const style =
    EVIDENCE_BADGE_STYLES[evidenceMeta.status] ||
    EVIDENCE_BADGE_STYLES.unverified;
  const Icon =
    evidenceMeta.status === "verified"
      ? ShieldCheck
      : evidenceMeta.status === "ambiguous"
        ? AlertCircle
        : evidenceMeta.status === "user-clarification"
          ? PencilLine
          : ShieldAlert;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${style}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {evidenceMeta.label}
    </span>
  );
}

function formatRange(meta) {
  if (!meta || meta.start === null || meta.end === null) return null;
  const lineText =
    meta.lineStart === meta.lineEnd
      ? `Line ${meta.lineStart}`
      : `Lines ${meta.lineStart}–${meta.lineEnd}`;
  return `Chars ${meta.start}–${meta.end} · ${lineText}`;
}

export default function ReviewItemCard({
  item,
  impacts = [],
  onMoveClassification,
}) {
  const [pendingTarget, setPendingTarget] = useState(null);
  const [noteInput, setNoteInput] = useState("");
  const [noteError, setNoteError] = useState("");
  const [traceOpen, setTraceOpen] = useState(false);

  const styles = SECTION_CARD_STYLES[item.status] || SECTION_CARD_STYLES.confirmed;
  const visibleEvidence = getVisibleEvidence(item);
  const evidenceMeta = getActiveEvidenceMeta(item);
  const rangeText = formatRange(evidenceMeta.meta);
  const linkedImpacts = impacts.filter((entry) => entry.impactType !== "unknown");
  const moveTargets = CLASSIFICATION_STATUSES.filter(
    (candidate) => candidate !== item.status
  );

  const handleTargetClick = (targetStatus) => {
    if (requiresClarificationNote(item, targetStatus)) {
      setPendingTarget(targetStatus);
      setNoteInput(item.userNote || "");
      setNoteError("");
      return;
    }

    const res = onMoveClassification(item.id, targetStatus);
    if (res?.ok) {
      setPendingTarget(null);
      setNoteInput("");
      setNoteError("");
    }
  };

  const handleConfirmMove = (event) => {
    event.preventDefault();
    if (!pendingTarget) return;

    const res = onMoveClassification(item.id, pendingTarget, noteInput);
    if (!res?.ok) {
      setNoteError(
        res?.error || "Please provide a clarification note before moving."
      );
      return;
    }
    setPendingTarget(null);
    setNoteInput("");
    setNoteError("");
  };

  const handleCancelMove = () => {
    setPendingTarget(null);
    setNoteInput("");
    setNoteError("");
  };

  const noteId = `clarification-note-${item.id}`;
  const drawerId = `trace-drawer-${item.id}`;
  const traceCountLabel =
    linkedImpacts.length > 0
      ? `${linkedImpacts.length} ${linkedImpacts.length === 1 ? "link" : "links"}`
      : "No linked items";

  return (
    <article
      id={`req-${item.traceId || item.id}`}
      className={`rounded-xl border p-4 transition-colors ${styles.card}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-start gap-2">
          {item.traceId && (
            <span className="mt-0.5 inline-flex shrink-0 items-center rounded-md bg-surface-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-border-subtle">
              {item.traceId}
            </span>
          )}
          <p className="min-w-0 flex-1 text-sm font-semibold leading-snug text-midnight">
            {item.text}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <EvidenceBadge evidenceMeta={evidenceMeta} />
          {item.status === "confirmed" && item.priority && (
            <PriorityBadge value={item.priority} />
          )}
          {item.status === "missing" && item.priority && (
            <PriorityBadge value={item.priority} prefix="Impact" />
          )}
          {item.isUserCorrected && (
            <span className="inline-flex items-center gap-1 rounded-full bg-lavender px-2.5 py-0.5 text-[11px] font-medium text-violet-dark ring-1 ring-inset ring-lavender-border">
              <PencilLine className="h-3 w-3 text-violet" aria-hidden="true" />
              Edited by you
            </span>
          )}
        </div>
      </div>

      {/* Original AI classification trail when user moved an item */}
      {item.isUserCorrected && (
        <p className="mt-1.5 text-[11px] font-medium text-slate-500">
          Originally classified by AI as:{" "}
          <span className="font-semibold text-slate-700">
            {CLASSIFICATION_LABELS[item.originalStatus]}
          </span>
        </p>
      )}

      {/* Exact original client-request quote (never shown for Missing items) */}
      {visibleEvidence && (
        <blockquote
          className={`mt-2.5 flex items-start gap-2 rounded-lg border-l-2 px-3 py-2 text-xs leading-relaxed ${styles.quoteWrap}`}
        >
          <Quote
            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${styles.quoteIcon}`}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <span>“{visibleEvidence}”</span>
            {rangeText && (
              <span className="mt-1 flex items-center gap-1 font-mono text-[10px] text-slate-500">
                <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                {rangeText}
              </span>
            )}
          </div>
        </blockquote>
      )}

      {/* Explicit unverified quote warning (never silently claim verified) */}
      {item.status !== "missing" &&
        visibleEvidence &&
        evidenceMeta.status === "unverified" && (
          <p className="mt-2 rounded-lg border border-rose-200/80 bg-rose-50/70 px-3 py-1.5 text-[11px] leading-relaxed text-rose-800">
            <span className="font-semibold">Unverified source match: </span>
            This quote could not be matched verbatim against the saved Original
            Submitted Request snapshot. Verify manually before locking scope.
          </p>
        )}

      {/* Repeated-phrase ambiguity note */}
      {item.status !== "missing" &&
        evidenceMeta.status === "ambiguous" &&
        evidenceMeta.meta?.matches?.length > 1 && (
          <p className="mt-2 rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-1.5 text-[11px] leading-relaxed text-amber-900">
            <span className="font-semibold">Repeated phrase detected: </span>
            Appears {evidenceMeta.meta.totalOccurrences} times in the original
            request. Assigned occurrence {evidenceMeta.meta.occurrenceIndex}{" "}
            ({rangeText}). Confirm the intended context manually.
          </p>
        )}

      {/* User-provided clarification note (kept visually distinct from original quotes) */}
      {item.userNote && item.status !== "missing" && (
        <div className="mt-2.5 rounded-lg border border-lavender-border bg-lavender/45 px-3 py-2 text-xs leading-relaxed text-slate-800">
          <span className="font-semibold text-violet-dark">
            User clarification (not from original request):{" "}
          </span>
          {item.userNote}
        </div>
      )}

      {/* Original explanation text preserved where relevant */}
      {item.status === "unclear" && item.whyUnclear && (
        <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
          <span className="font-semibold text-amber-900">Why unclear: </span>
          {item.whyUnclear}
        </p>
      )}

      {item.status === "missing" && item.reason && (
        <p className="mt-2 text-xs leading-relaxed text-slate-600">
          {item.reason}
        </p>
      )}

      {item.status === "confirmed" && !visibleEvidence && !item.userNote && (
        <p className="mt-2 text-xs text-slate-500">
          No original client-request quotation attached.
        </p>
      )}

      {/* Inline Move To... controls + collapsible Traceability & Impact drawer */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle/80 pt-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
            Move to:
          </span>
          {moveTargets.map((targetStatus) => (
            <button
              key={targetStatus}
              type="button"
              onClick={() => handleTargetClick(targetStatus)}
              aria-label={`Move "${item.text}" to ${CLASSIFICATION_LABELS[targetStatus]}`}
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                pendingTarget === targetStatus
                  ? "border-violet bg-lavender text-violet-dark"
                  : "border-border-subtle bg-white text-slate-600 hover:border-slate-300 hover:bg-surface-muted hover:text-midnight"
              }`}
            >
              {CLASSIFICATION_LABELS[targetStatus]}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setTraceOpen((prev) => !prev)}
          aria-expanded={traceOpen}
          aria-controls={drawerId}
          className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-surface-muted hover:text-midnight"
        >
          <GitFork className="h-3 w-3 text-slate-500" aria-hidden="true" />
          Traceability ({traceCountLabel})
          {traceOpen ? (
            <ChevronUp className="h-3 w-3 text-slate-500" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3 w-3 text-slate-500" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Collapsible Traceability & Impact Drawer */}
      {traceOpen && (
        <div
          id={drawerId}
          className="mt-3 space-y-2.5 rounded-lg border border-border-subtle bg-surface/70 p-3 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-midnight">
              Source Evidence &amp; Downstream Impact
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              ID: {item.traceId || item.id} · AI:{" "}
              {CLASSIFICATION_LABELS[item.originalStatus]} → Now:{" "}
              {CLASSIFICATION_LABELS[item.status]}
            </span>
          </div>

          <div className="rounded-md border border-border-subtle bg-white px-3 py-2 text-[11px] leading-relaxed text-slate-600">
            <span className="font-semibold text-slate-800">Source status: </span>
            {evidenceMeta.status === "missing" && (
              <span>
                No source quotation — this item is classified as Missing (not
                stated in request). Original AI evidence, if any, is hidden
                while in Missing.
              </span>
            )}
            {evidenceMeta.status === "user-clarification" && (
              <span>
                Added via user clarification note (not quoted from the original
                client request).
              </span>
            )}
            {evidenceMeta.status === "verified" && (
              <span>
                Verbatim match confirmed in Original Submitted Request
                {rangeText ? ` (${rangeText})` : ""}.
              </span>
            )}
            {evidenceMeta.status === "ambiguous" && (
              <span>
                Repeated phrase matched {evidenceMeta.meta?.totalOccurrences}{" "}
                locations:{" "}
                {(evidenceMeta.meta?.matches || [])
                  .map(
                    (m, idx) =>
                      `#${idx + 1} [${m.start}–${m.end}, L${m.lineStart}]`
                  )
                  .join(", ")}
                .
              </span>
            )}
            {evidenceMeta.status === "unverified" && (
              <span>
                No exact match verified against the Original Submitted Request
                snapshot. Manual verification required.
              </span>
            )}
          </div>

          {linkedImpacts.length === 0 ? (
            <div className="flex items-start gap-2 rounded-md border border-dashed border-slate-300 bg-white px-3 py-2 text-[11px] text-slate-600">
              <HelpCircle
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                aria-hidden="true"
              />
              <span>
                <span className="font-semibold text-slate-700">Unknown: </span>
                No explicit or term-matched deliverable, question, or dependency
                links were detected. Review downstream scope manually if this
                item changes.
              </span>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {linkedImpacts.map((impact) => (
                <li
                  key={`${impact.elementType}-${impact.elementId}`}
                  className="rounded-md border border-border-subtle bg-white px-3 py-2"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${
                        IMPACT_BADGE_STYLES[impact.impactType] ||
                        IMPACT_BADGE_STYLES.unknown
                      }`}
                    >
                      {impact.impactType === "direct"
                        ? "Direct"
                        : impact.impactType === "indirect"
                          ? "Indirect"
                          : "Unknown"}
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-slate-600">
                      {impact.elementTraceId}
                    </span>
                    <span className="text-[10px] font-medium text-slate-500">
                      {ELEMENT_TYPE_LABELS[impact.elementType] ||
                        impact.elementType}
                    </span>
                    {impact.requiresReview && (
                      <span className="ml-auto rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200/80">
                        Review required
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-midnight">
                    {impact.elementLabel}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {impact.reason}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Required clarification prompt when promoting Missing -> Confirmed/Unclear */}
      {pendingTarget && (
        <form
          onSubmit={handleConfirmMove}
          className="mt-3 rounded-lg border border-lavender-border bg-lavender/40 p-3"
        >
          <label
            htmlFor={noteId}
            className="block text-xs font-semibold text-midnight"
          >
            Clarification note required to move to{" "}
            {CLASSIFICATION_LABELS[pendingTarget]}
          </label>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Stored separately as user clarification — never shown as an original
            client-request quotation.
          </p>
          <textarea
            id={noteId}
            value={noteInput}
            onChange={(e) => {
              setNoteInput(e.target.value);
              if (noteError) setNoteError("");
            }}
            rows={2}
            placeholder="Describe the confirmation or clarification provided..."
            className="mt-2 w-full resize-y rounded-lg border border-border-subtle bg-white px-3 py-2 text-xs text-midnight placeholder:text-slate-400 focus:border-violet focus:ring-2 focus:ring-violet/15 focus:outline-none"
          />
          {noteError && (
            <p
              role="alert"
              className="mt-1.5 text-[11px] font-medium text-rose-700"
            >
              {noteError}
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="submit"
              className="rounded-lg bg-violet px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-violet-hover"
            >
              Confirm move
            </button>
            <button
              type="button"
              onClick={handleCancelMove}
              className="rounded-lg border border-border-subtle bg-white px-3 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-surface-muted hover:text-midnight"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </article>
  );
}
