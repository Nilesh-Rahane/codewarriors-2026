/**
 * Builds the validated POST /api/estimate payload from the current human-reviewed
 * BriefReady state while keeping original client quotes strictly separate from
 * user-provided clarification notes.
 */
export function buildEstimatePayload({
  analysisResult,
  submittedRequest = "",
  reviewItems = [],
  deliverables = [],
  checkedDeliverables = {},
}) {
  if (!analysisResult || typeof submittedRequest !== "string" || !submittedRequest.trim()) {
    return null;
  }

  const confirmedRequirements = [];
  const unclearRequirements = [];
  const missingDecisions = [];

  for (const item of Array.isArray(reviewItems) ? reviewItems : []) {
    const base = {
      traceId: item.traceId || item.id,
      evidence:
        item.status === "missing" || item.originalStatus === "missing"
          ? null
          : item.evidence || null,
      userNote: item.userNote || null,
      isUserCorrected: Boolean(item.isUserCorrected),
      originalStatus: item.originalStatus || item.status,
    };

    if (item.status === "confirmed") {
      confirmedRequirements.push({
        ...base,
        requirement: item.text,
        priority: item.priority || "Medium",
      });
    } else if (item.status === "unclear") {
      unclearRequirements.push({
        ...base,
        requirement: item.text,
        whyUnclear: item.whyUnclear || null,
      });
    } else {
      missingDecisions.push({
        ...base,
        evidence: null,
        decision: item.text,
        importance: item.priority || "Medium",
        reason: item.reason || null,
      });
    }
  }

  const mappedDeliverables = (Array.isArray(deliverables) ? deliverables : []).map(
    (d) => ({
      traceId: d.traceId || d.id,
      item: d.item,
      completed: Boolean(checkedDeliverables[d.id]),
    })
  );

  return {
    projectTitle: analysisResult.projectTitle || "Untitled Project",
    summary: analysisResult.summary || "",
    originalRequest: submittedRequest,
    confirmedRequirements,
    unclearRequirements,
    missingDecisions,
    deliverables: mappedDeliverables,
  };
}

/**
 * Produces a deterministic fingerprint of the current reviewed state so the UI
 * can reliably flag an existing estimate as stale after any human edit.
 */
export function computeEstimateInputSignature({
  submittedRequest = "",
  reviewItems = [],
  deliverables = [],
  checkedDeliverables = {},
}) {
  const safeItems = (Array.isArray(reviewItems) ? reviewItems : []).map((item) => ({
    traceId: item.traceId || item.id,
    status: item.status,
    text: item.text,
    priority: item.priority || null,
    userNote: item.userNote || null,
    isUserCorrected: Boolean(item.isUserCorrected),
  }));

  const safeDeliverables = (Array.isArray(deliverables) ? deliverables : []).map(
    (d) => ({
      traceId: d.traceId || d.id,
      item: d.item,
      completed: Boolean(checkedDeliverables[d.id]),
    })
  );

  return JSON.stringify({
    submittedRequest,
    items: safeItems,
    deliverables: safeDeliverables,
  });
}

/**
 * Returns true when an estimate exists and its captured input signature no longer
 * matches the current reviewed state.
 */
export function isEstimateStale(estimateSignature, currentSignature) {
  if (!estimateSignature || !currentSignature) return false;
  return estimateSignature !== currentSignature;
}

/**
 * Normalizes backend estimation tasks for safe ingestion into the Phase 9C
 * deterministic traceability graph.
 */
export function extractTraceableTasks(estimate) {
  if (!estimate || !Array.isArray(estimate.tasks)) return [];
  return estimate.tasks.map((task) => ({
    id: task.id,
    title: task.title,
    description: task.description,
    linkedRequirementIds: Array.isArray(task.linkedRequirementIds)
      ? task.linkedRequirementIds
      : [],
    linkedDeliverableIds: Array.isArray(task.linkedDeliverableIds)
      ? task.linkedDeliverableIds
      : [],
    dependsOn: Array.isArray(task.dependsOn) ? task.dependsOn : [],
  }));
}

export function formatRange(min, max, unitLabel) {
  const formattedMin = Number.isInteger(min) ? String(min) : String(Number(min.toFixed(1)));
  const formattedMax = Number.isInteger(max) ? String(max) : String(Number(max.toFixed(1)));
  if (formattedMin === formattedMax) {
    return `${formattedMin} ${unitLabel}`;
  }
  return `${formattedMin}–${formattedMax} ${unitLabel}`;
}
