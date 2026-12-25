import { getTraceabilitySummary } from "./traceability.js";

export const PROPOSAL_SECTION_DEFS = Object.freeze([
  { key: "projectOverview", label: "A. Project Overview" },
  { key: "projectObjectives", label: "B. Project Objectives" },
  { key: "scopeOfWork", label: "C. Scope of Work" },
  { key: "deliverables", label: "D. Deliverables" },
  { key: "implementationApproach", label: "E. Implementation Approach" },
  { key: "timelineAndMilestones", label: "F. Timeline & Milestones" },
  { key: "effortAndResources", label: "G. Effort & Resources" },
  { key: "assumptionsAndConstraints", label: "H. Assumptions & Constraints" },
  { key: "acceptanceCriteria", label: "I. Acceptance Criteria" },
  { key: "clientResponsibilities", label: "J. Client Responsibilities" },
  { key: "changeManagement", label: "K. Change Management" },
  { key: "commercialInformation", label: "L. Commercial Information" },
]);

/**
 * Builds the validated POST /api/proposal request payload from the current
 * human-reviewed BriefReady state, traceability summary, and optional estimate.
 */
export function buildProposalPayload({
  analysisResult,
  submittedRequest = "",
  reviewItems = [],
  deliverables = [],
  questions = [],
  checkedDeliverables = {},
  estimate = null,
}) {
  if (
    !analysisResult ||
    typeof submittedRequest !== "string" ||
    !submittedRequest.trim()
  ) {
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

  const mappedQuestions = (Array.isArray(questions) ? questions : []).map(
    (q, idx) => ({
      traceId: q.traceId || `Q-${idx + 1}`,
      question: q.question,
      priority: q.priority || "Medium",
      reason: q.reason || "",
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
    clientQuestions: mappedQuestions,
    traceabilitySummary: getTraceabilitySummary(reviewItems),
    estimation: estimate || null,
  };
}

/**
 * Deterministic fingerprint used to flag an existing proposal as stale when
 * requirements, classifications, deliverables, or estimation data change.
 */
export function computeProposalInputSignature({
  submittedRequest = "",
  reviewItems = [],
  deliverables = [],
  checkedDeliverables = {},
  estimate = null,
}) {
  return JSON.stringify({
    submittedRequest,
    items: (Array.isArray(reviewItems) ? reviewItems : []).map((item) => ({
      traceId: item.traceId || item.id,
      status: item.status,
      text: item.text,
      userNote: item.userNote || null,
      isUserCorrected: Boolean(item.isUserCorrected),
    })),
    deliverables: (Array.isArray(deliverables) ? deliverables : []).map((d) => ({
      traceId: d.traceId || d.id,
      item: d.item,
      completed: Boolean(checkedDeliverables[d.id]),
    })),
    estimate: estimate
      ? {
          complexity: estimate.complexity?.level,
          timeline: [
            estimate.timeline?.minDuration,
            estimate.timeline?.maxDuration,
            estimate.timeline?.unit,
          ],
          effort: [estimate.effort?.minHours, estimate.effort?.maxHours],
          tasks: (estimate.tasks || []).map((t) => ({
            id: t.id,
            minHours: t.minHours,
            maxHours: t.maxHours,
            dependsOn: t.dependsOn,
          })),
        }
      : null,
  });
}

export function isProposalStale(proposalSignature, currentSignature) {
  if (!proposalSignature || !currentSignature) return false;
  return proposalSignature !== currentSignature;
}

function formatList(items, fallback = "None listed.") {
  if (!Array.isArray(items) || items.length === 0) return fallback;
  return items.map((item) => `- ${item}`).join("\n");
}

/**
 * Converts one structured proposal section into clean editable plain text.
 */
export function formatProposalSectionText(sectionKey, proposal) {
  if (!proposal || typeof proposal !== "object") return "";

  switch (sectionKey) {
    case "projectOverview": {
      const s = proposal.projectOverview;
      if (!s) return "";
      return `Project Title: ${s.projectTitle}\n\nExecutive Summary:\n${s.executiveSummary}\n\nBackground & Business Objective:\n${s.backgroundAndObjective}`;
    }
    case "projectObjectives": {
      const s = proposal.projectObjectives;
      if (!s) return "";
      const objectives = s.objectives?.length
        ? s.objectives
            .map(
              (o, i) =>
                `${i + 1}. ${o.statement}\n   Target: ${o.measurableTarget}`
            )
            .join("\n")
        : "To be confirmed.";
      return `Objectives:\n${objectives}\n\nExpected Outcomes:\n${formatList(
        s.expectedOutcomes
      )}`;
    }
    case "scopeOfWork": {
      const s = proposal.scopeOfWork;
      if (!s) return "";
      const inScope = s.inScope?.length
        ? s.inScope
            .map(
              (entry) =>
                `- ${entry.item}${
                  entry.linkedRequirementIds?.length
                    ? ` [${entry.linkedRequirementIds.join(", ")}]`
                    : ""
                }`
            )
            .join("\n")
        : "None confirmed yet.";
      const pending = s.unclearRequirementsRequiringConfirmation?.length
        ? s.unclearRequirementsRequiringConfirmation
            .map(
              (entry) =>
                `- [${entry.traceId}] ${entry.summary}\n  Confirmation needed: ${entry.confirmationNeeded}`
            )
            .join("\n")
        : "None.";
      return `In Scope (Confirmed):\n${inScope}\n\nOut of Scope:\n${formatList(
        s.outOfScope
      )}\n\nPending Confirmation (Not Included in Agreed Scope):\n${pending}`;
    }
    case "deliverables": {
      if (!Array.isArray(proposal.deliverables) || proposal.deliverables.length === 0) {
        return "No concrete deliverables confirmed yet.";
      }
      return proposal.deliverables
        .map(
          (d) =>
            `- [${d.deliverableId}] ${d.description}${
              d.linkedRequirementIds?.length
                ? ` (Reqs: ${d.linkedRequirementIds.join(", ")})`
                : ""
            }\n  Completion expectation: ${d.completionExpectation}`
        )
        .join("\n");
    }
    case "implementationApproach": {
      const s = proposal.implementationApproach;
      if (!s) return "";
      const phases = s.phases?.length
        ? s.phases.map((p, i) => `${i + 1}. ${p.name}: ${p.summary}`).join("\n")
        : "To be confirmed.";
      return `Phases:\n${phases}\n\nTechnical Approach:\n${s.technicalApproach}\n\nDependencies & Prerequisites:\n${formatList(
        s.dependenciesAndPrerequisites
      )}`;
    }
    case "timelineAndMilestones": {
      const s = proposal.timelineAndMilestones;
      if (!s) return "";
      const milestones = s.milestones?.length
        ? s.milestones
            .map(
              (m) =>
                `- ${m.name}: ${m.durationRange}${
                  m.linkedTaskIds?.length
                    ? ` [Tasks: ${m.linkedTaskIds.join(", ")}]`
                    : ""
                }`
            )
            .join("\n")
        : "To be confirmed.";
      return `${s.summary}\n\nMilestones:\n${milestones}`;
    }
    case "effortAndResources": {
      const s = proposal.effortAndResources;
      if (!s) return "";
      const roles = s.roles?.length
        ? s.roles
            .map((r) => `- ${r.role}: ${r.range} (${r.focus})`)
            .join("\n")
        : "Estimation unavailable — generate an estimate first for role breakdowns.";
      return `Status: ${
        s.availability === "estimated" ? "Estimated range" : "Estimation unavailable"
      }\nEffort Range: ${s.effortRange}\n\n${s.summary}\n\nSuggested Roles:\n${roles}`;
    }
    case "assumptionsAndConstraints": {
      const s = proposal.assumptionsAndConstraints;
      if (!s) return "";
      return `Confirmed Facts:\n${formatList(
        s.confirmedFacts
      )}\n\nEstimation Assumptions:\n${formatList(
        s.estimationAssumptions
      )}\n\nUnresolved Decisions:\n${formatList(
        s.unresolvedDecisions
      )}\n\nRisks & Constraints:\n${formatList(s.risksAndConstraints)}`;
    }
    case "acceptanceCriteria": {
      if (
        !Array.isArray(proposal.acceptanceCriteria) ||
        proposal.acceptanceCriteria.length === 0
      ) {
        return "To be confirmed.";
      }
      return proposal.acceptanceCriteria
        .map(
          (ac) =>
            `- [${ac.id}] ${ac.criterion}\n  Verification: ${ac.verificationMethod}${
              ac.linkedIds?.length ? ` | Linked: ${ac.linkedIds.join(", ")}` : ""
            }`
        )
        .join("\n");
    }
    case "clientResponsibilities": {
      const s = proposal.clientResponsibilities;
      if (!s) return "";
      return `Information Needed:\n${formatList(
        s.informationNeeded
      )}\n\nRequired Approvals:\n${formatList(
        s.requiredApprovals
      )}\n\nClient Dependencies:\n${formatList(s.dependencies)}`;
    }
    case "changeManagement": {
      const s = proposal.changeManagement;
      if (!s) return "";
      return `${s.processSummary}\n\nImpact Review:\n${s.impactReviewApproach}\n\nTraceability Reference:\n${s.traceabilityReference}`;
    }
    case "commercialInformation": {
      const s = proposal.commercialInformation;
      if (!s) return "";
      return `Budget: ${s.budget}\nPayment Terms: ${s.paymentTerms}\nContractual Terms: ${s.contractualTerms}`;
    }
    default:
      return "";
  }
}

/**
 * Hydrates editable plain-text representations of every proposal section
 * without mutating the original API response.
 */
export function hydrateEditableProposal(proposal) {
  const sections = {};
  for (const def of PROPOSAL_SECTION_DEFS) {
    sections[def.key] = formatProposalSectionText(def.key, proposal);
  }
  return sections;
}

/**
 * Returns true when any editable section diverges from the original generated text.
 */
export function hasManualProposalEdits(
  editableSections = {},
  originalSections = {}
) {
  return PROPOSAL_SECTION_DEFS.some(
    (def) =>
      String(editableSections[def.key] ?? "") !==
      String(originalSections[def.key] ?? "")
  );
}

/**
 * Formats the full Proposal & SOW for clipboard export using the user's latest
 * edited text for every section.
 */
export function formatProposalForCopy(editableSections = {}, projectTitle = "") {
  const parts = [];
  const headerTitle = String(projectTitle || "").trim();
  if (headerTitle) {
    parts.push(`PROJECT PROPOSAL & STATEMENT OF WORK — ${headerTitle}`);
  } else {
    parts.push("PROJECT PROPOSAL & STATEMENT OF WORK");
  }

  let hasBody = false;
  for (const def of PROPOSAL_SECTION_DEFS) {
    const text = String(editableSections[def.key] ?? "").trim();
    if (!text) continue;
    hasBody = true;
    parts.push(`## ${def.label}\n${text}`);
  }

  return hasBody ? parts.join("\n\n") : "";
}

/**
 * Extracts linked proposal sections so the existing Phase 9C deterministic
 * traceability graph can report direct proposal impacts when requirements change.
 */
export function extractTraceableProposalSections(proposal) {
  if (!proposal || typeof proposal !== "object") return [];
  const sections = [];

  const inScopeIds = [
    ...new Set(
      (proposal.scopeOfWork?.inScope || []).flatMap(
        (entry) => entry.linkedRequirementIds || []
      )
    ),
  ];
  if (inScopeIds.length > 0) {
    sections.push({
      id: "SOW-SCOPE",
      title: "Scope of Work (In Scope)",
      linkedRequirementIds: inScopeIds,
    });
  }

  const deliverableIds = [
    ...new Set(
      (proposal.deliverables || []).flatMap(
        (entry) => entry.linkedRequirementIds || []
      )
    ),
  ];
  if (deliverableIds.length > 0) {
    sections.push({
      id: "SOW-DELIVERABLES",
      title: "Proposal Deliverables",
      linkedRequirementIds: deliverableIds,
    });
  }

  const acIds = [
    ...new Set(
      (proposal.acceptanceCriteria || []).flatMap(
        (entry) => entry.linkedIds || []
      )
    ),
  ];
  if (acIds.length > 0) {
    sections.push({
      id: "SOW-ACCEPTANCE",
      title: "Acceptance Criteria",
      linkedRequirementIds: acIds,
    });
  }

  return sections;
}
