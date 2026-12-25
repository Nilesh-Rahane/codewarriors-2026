import { attachSourceTraceability } from "./traceability.js";

export const CLASSIFICATION_STATUSES = ["confirmed", "unclear", "missing"];

export const CLASSIFICATION_LABELS = Object.freeze({
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
});

/**
 * Hydrates a raw /api/analyze response into immutable-origin review state
 * with stable client-side item IDs, permanent traceIds, and exact source span metadata.
 */
export function hydrateReviewState(analysisResult, submittedRequest = "") {
  if (!analysisResult) {
    return {
      reviewItems: [],
      deliverables: [],
      questions: [],
      checkedDeliverables: {},
    };
  }

  const confirmedItems = (analysisResult.confirmedRequirements || []).map(
    (entry, index) => ({
      id: `confirmed-${index}`,
      traceId: `REQ-C${index + 1}`,
      status: "confirmed",
      originalStatus: "confirmed",
      text: entry.requirement,
      priority: entry.priority || "Medium",
      evidence: entry.evidence || null,
      whyUnclear: null,
      reason: null,
      userNote: null,
      isUserCorrected: false,
    })
  );

  const unclearItems = (analysisResult.unclearRequirements || []).map(
    (entry, index) => ({
      id: `unclear-${index}`,
      traceId: `REQ-U${index + 1}`,
      status: "unclear",
      originalStatus: "unclear",
      text: entry.requirement,
      priority: null,
      evidence: entry.evidence || null,
      whyUnclear: entry.whyUnclear || null,
      reason: null,
      userNote: null,
      isUserCorrected: false,
    })
  );

  const missingItems = (analysisResult.missingDecisions || []).map(
    (entry, index) => ({
      id: `missing-${index}`,
      traceId: `DEC-M${index + 1}`,
      status: "missing",
      originalStatus: "missing",
      text: entry.decision,
      priority: entry.importance || "Medium",
      evidence: null,
      whyUnclear: null,
      reason: entry.reason || null,
      userNote: null,
      isUserCorrected: false,
    })
  );

  const deliverables = (analysisResult.deliverables || []).map(
    (entry, index) => ({
      id: `deliverable-${index}`,
      traceId: `DEL-${index + 1}`,
      item: entry.item,
      originalCompleted: Boolean(entry.completed),
    })
  );

  const questions = (analysisResult.clientQuestions || []).map(
    (entry, index) => ({
      id: `question-${index}`,
      traceId: `Q-${index + 1}`,
      question: entry.question,
      priority: entry.priority || "Medium",
      reason: entry.reason || "",
    })
  );

  const checkedDeliverables = {};
  for (const deliverable of deliverables) {
    checkedDeliverables[deliverable.id] = deliverable.originalCompleted;
  }

  const rawReviewItems = [...confirmedItems, ...unclearItems, ...missingItems];
  const reviewItems = attachSourceTraceability(rawReviewItems, submittedRequest);

  return {
    reviewItems,
    deliverables,
    questions,
    checkedDeliverables,
  };
}

/**
 * Restores classifications and checklist state back to the original AI output.
 */
export function restoreAiReviewState(analysisResult, submittedRequest = "") {
  return hydrateReviewState(analysisResult, submittedRequest);
}

/**
 * Groups review items into confirmed, unclear, and missing buckets
 * while preserving stable item identity and ordering.
 */
export function groupReviewItems(reviewItems = []) {
  return {
    confirmed: reviewItems.filter((item) => item.status === "confirmed"),
    unclear: reviewItems.filter((item) => item.status === "unclear"),
    missing: reviewItems.filter((item) => item.status === "missing"),
  };
}

/**
 * Returns the original client-request quotation ONLY for active Confirmed or Unclear items.
 * Missing items must never expose a source quotation in the active view.
 */
export function getVisibleEvidence(item) {
  if (!item || item.status === "missing") return null;
  return item.evidence || null;
}

/**
 * Counts items whose current classification differs from the original AI classification.
 */
export function countUserCorrections(reviewItems = []) {
  return reviewItems.filter((item) => item.isUserCorrected).length;
}

/**
 * Checks whether any deliverable checkbox differs from its initial AI state.
 */
export function hasChecklistChanges(deliverables = [], checkedDeliverables = {}) {
  return deliverables.some(
    (deliverable) =>
      Boolean(checkedDeliverables[deliverable.id]) !==
      Boolean(deliverable.originalCompleted)
  );
}

/**
 * Determines whether moving an item to targetStatus requires a user clarification note.
 * Genuinely Missing items always require a note when moved to Confirmed or Unclear.
 * Returning a quoted item moved to Missing back to its exact original Confirmed/Unclear
 * status restores the original verified quote without demanding a redundant note.
 */
export function requiresClarificationNote(item, targetStatus) {
  if (!item || item.status !== "missing") return false;
  if (targetStatus !== "confirmed" && targetStatus !== "unclear") return false;

  const isRestoringQuotedOriginal =
    targetStatus === item.originalStatus &&
    item.originalStatus !== "missing" &&
    Boolean(item.evidence);

  return !isRestoringQuotedOriginal;
}

/**
 * Moves a single review item between Confirmed, Unclear, and Missing without
 * duplicating items or mutating original AI evidence/status metadata.
 *
 * Moving a Missing item to Confirmed or Unclear requires a user clarification note,
 * which is stored separately from original client-request quotations.
 */
export function moveReviewItem(reviewItems, itemId, targetStatus, userNote = "") {
  if (!CLASSIFICATION_STATUSES.includes(targetStatus)) {
    return {
      ok: false,
      items: reviewItems,
      error: "Invalid target classification.",
    };
  }

  const existing = reviewItems.find((item) => item.id === itemId);
  if (!existing) {
    return {
      ok: false,
      items: reviewItems,
      error: "Item could not be found.",
    };
  }

  if (existing.status === targetStatus) {
    return {
      ok: true,
      items: reviewItems,
      movedItem: existing,
    };
  }

  const trimmedNote = typeof userNote === "string" ? userNote.trim() : "";
  const requiresNote = requiresClarificationNote(existing, targetStatus);

  if (requiresNote && trimmedNote.length === 0) {
    return {
      ok: false,
      items: reviewItems,
      error:
        "Please enter a clarification note explaining why this Missing item is being reclassified.",
    };
  }

  const isRestoredToOriginal = targetStatus === existing.originalStatus;

  const updatedItem = {
    ...existing,
    status: targetStatus,
    // Keep original AI evidence/whyUnclear/reason/originalStatus intact for audit & restoration
    userNote: isRestoredToOriginal
      ? null
      : trimmedNote || existing.userNote || null,
    isUserCorrected: !isRestoredToOriginal,
  };

  const nextItems = reviewItems.map((item) =>
    item.id === itemId ? updatedItem : item
  );

  return {
    ok: true,
    items: nextItems,
    movedItem: updatedItem,
  };
}

/**
 * Formats the editable project brief text for copying.
 * Returns an empty string when blank/whitespace-only so callers can guard cleanly.
 */
export function formatBriefForCopy(draftBrief) {
  if (typeof draftBrief !== "string") return "";
  return draftBrief.trim().length === 0 ? "" : draftBrief;
}

/**
 * Formats the current deliverables checklist reflecting live checked/unchecked state.
 */
export function formatChecklistForCopy(deliverables = [], checkedDeliverables = {}) {
  if (!Array.isArray(deliverables) || deliverables.length === 0) return "";

  return deliverables
    .map((deliverable) => {
      const checked = Boolean(checkedDeliverables[deliverable.id]);
      return `- [${checked ? "x" : " "}] ${deliverable.item}`;
    })
    .join("\n");
}

/**
 * Formats currently displayed client questions preserving numbering, priority, and reason.
 */
export function formatQuestionsForCopy(clientQuestions = []) {
  if (!Array.isArray(clientQuestions) || clientQuestions.length === 0) return "";

  return clientQuestions
    .map((entry, index) => {
      const header = `${index + 1}. [${entry.priority || "Medium"}] ${entry.question}`;
      if (entry.reason && String(entry.reason).trim()) {
        return `${header}\n   Why it matters: ${entry.reason}`;
      }
      return header;
    })
    .join("\n\n");
}
