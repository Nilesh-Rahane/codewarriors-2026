import { z } from "zod";
import { env } from "../config/env.js";
import { toGeminiJsonSchema } from "../services/geminiService.js";
import { prioritySchema } from "./analysisSchema.js";
import { estimateResponseSchema } from "./estimateSchema.js";

const nonEmptyString = z.string().trim().min(1, "Field cannot be empty.");

const VAGUE_CRITERIA_PATTERNS = [
  /^works?\s+(properly|well|correctly|fine|as expected)\.?$/i,
  /^looks?\s+(good|great|modern|nice|clean|attractive)\.?$/i,
  /^(is\s+)?(fast|simple|easy to use|user[- ]friendly|scalable|reliable|bug[- ]?free)\.?$/i,
  /^tbd\.?$/i,
  /^to be confirmed\.?$/i,
];

const reviewedBaseSchema = {
  traceId: nonEmptyString,
  evidence: z.string().nullable().optional(),
  userNote: z.string().nullable().optional(),
  isUserCorrected: z.boolean().optional(),
  originalStatus: z.enum(["confirmed", "unclear", "missing"]).optional(),
};

const proposalConfirmedSchema = z.object({
  ...reviewedBaseSchema,
  requirement: nonEmptyString,
  priority: prioritySchema.nullable().optional(),
});

const proposalUnclearSchema = z.object({
  ...reviewedBaseSchema,
  requirement: nonEmptyString,
  whyUnclear: z.string().nullable().optional(),
});

const proposalMissingSchema = z.object({
  ...reviewedBaseSchema,
  decision: nonEmptyString,
  importance: prioritySchema.nullable().optional(),
  reason: z.string().nullable().optional(),
});

const proposalDeliverableInputSchema = z.object({
  traceId: nonEmptyString,
  item: nonEmptyString,
  completed: z.boolean().optional(),
});

const proposalQuestionInputSchema = z.object({
  traceId: nonEmptyString,
  question: nonEmptyString,
  priority: prioritySchema.nullable().optional(),
  reason: z.string().nullable().optional(),
});

export const proposalRequestSchema = z
  .object({
    projectTitle: nonEmptyString.max(300, "Project title is too long."),
    summary: z.string().trim().max(2000).optional().default(""),
    originalRequest: z
      .string({
        error: (issue) =>
          issue.input === undefined
            ? 'The "originalRequest" field is required.'
            : 'The "originalRequest" field must be a string.',
      })
      .trim()
      .min(1, "Original project request cannot be empty.")
      .max(
        env.analyzeMaxLength,
        `Original project request exceeds the maximum allowed length of ${env.analyzeMaxLength} characters.`
      ),
    confirmedRequirements: z.array(proposalConfirmedSchema).max(100).default([]),
    unclearRequirements: z.array(proposalUnclearSchema).max(100).default([]),
    missingDecisions: z.array(proposalMissingSchema).max(100).default([]),
    deliverables: z.array(proposalDeliverableInputSchema).max(100).default([]),
    clientQuestions: z.array(proposalQuestionInputSchema).max(100).default([]),
    traceabilitySummary: z
      .object({
        total: z.number().int().min(0),
        verified: z.number().int().min(0),
        ambiguous: z.number().int().min(0),
        unverified: z.number().int().min(0),
        missing: z.number().int().min(0),
        userClarifications: z.number().int().min(0).optional().default(0),
        userEdited: z.number().int().min(0).optional().default(0),
      })
      .optional(),
    estimation: estimateResponseSchema.nullable().optional().default(null),
  })
  .superRefine((data, ctx) => {
    const seenIds = new Set();
    const groups = [
      ["confirmedRequirements", data.confirmedRequirements],
      ["unclearRequirements", data.unclearRequirements],
      ["missingDecisions", data.missingDecisions],
      ["deliverables", data.deliverables],
      ["clientQuestions", data.clientQuestions],
    ];

    for (const [groupName, items] of groups) {
      items.forEach((entry, index) => {
        if (seenIds.has(entry.traceId)) {
          ctx.addIssue({
            code: "custom",
            path: [groupName, index, "traceId"],
            message: `Duplicate traceId "${entry.traceId}" is not allowed.`,
          });
        }
        seenIds.add(entry.traceId);
      });
    }

    const totalScopeItems =
      data.confirmedRequirements.length +
      data.unclearRequirements.length +
      data.missingDecisions.length +
      data.deliverables.length;

    if (totalScopeItems === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmedRequirements"],
        message:
          "At least one requirement, missing decision, or deliverable is required to generate a proposal.",
      });
    }

    const serializedLength = JSON.stringify(data).length;
    if (serializedLength > env.aiStructuredMaxLength) {
      ctx.addIssue({
        code: "custom",
        path: [],
        message: `Structured proposal input exceeds the maximum allowed size of ${env.aiStructuredMaxLength} characters.`,
      });
    }
  });

export const proposalResponseSchema = z.object({
  projectOverview: z.object({
    projectTitle: nonEmptyString,
    executiveSummary: nonEmptyString,
    backgroundAndObjective: nonEmptyString,
  }),
  projectObjectives: z.object({
    objectives: z.array(
      z.object({
        statement: nonEmptyString,
        measurableTarget: nonEmptyString,
      })
    ),
    expectedOutcomes: z.array(nonEmptyString),
  }),
  scopeOfWork: z.object({
    inScope: z.array(
      z.object({
        item: nonEmptyString,
        linkedRequirementIds: z.array(nonEmptyString),
      })
    ),
    outOfScope: z.array(nonEmptyString),
    confirmedRequirements: z.array(
      z.object({
        traceId: nonEmptyString,
        summary: nonEmptyString,
      })
    ),
    unclearRequirementsRequiringConfirmation: z.array(
      z.object({
        traceId: nonEmptyString,
        summary: nonEmptyString,
        confirmationNeeded: nonEmptyString,
      })
    ),
  }),
  deliverables: z.array(
    z.object({
      deliverableId: nonEmptyString,
      description: nonEmptyString,
      linkedRequirementIds: z.array(nonEmptyString),
      completionExpectation: nonEmptyString,
    })
  ),
  implementationApproach: z.object({
    phases: z.array(
      z.object({
        name: nonEmptyString,
        summary: nonEmptyString,
      })
    ),
    technicalApproach: nonEmptyString,
    dependenciesAndPrerequisites: z.array(nonEmptyString),
  }),
  timelineAndMilestones: z.object({
    summary: nonEmptyString,
    isEstimated: z.boolean(),
    milestones: z.array(
      z.object({
        name: nonEmptyString,
        durationRange: nonEmptyString,
        linkedTaskIds: z.array(nonEmptyString),
      })
    ),
  }),
  effortAndResources: z.object({
    availability: z.enum(["estimated", "unavailable"]),
    summary: nonEmptyString,
    effortRange: nonEmptyString,
    roles: z.array(
      z.object({
        role: nonEmptyString,
        range: nonEmptyString,
        focus: nonEmptyString,
      })
    ),
  }),
  assumptionsAndConstraints: z.object({
    confirmedFacts: z.array(nonEmptyString),
    estimationAssumptions: z.array(nonEmptyString),
    unresolvedDecisions: z.array(nonEmptyString),
    risksAndConstraints: z.array(nonEmptyString),
  }),
  acceptanceCriteria: z.array(
    z.object({
      id: nonEmptyString,
      criterion: nonEmptyString,
      verificationMethod: nonEmptyString,
      linkedIds: z.array(nonEmptyString),
    })
  ),
  clientResponsibilities: z.object({
    informationNeeded: z.array(nonEmptyString),
    requiredApprovals: z.array(nonEmptyString),
    dependencies: z.array(nonEmptyString),
  }),
  changeManagement: z.object({
    processSummary: nonEmptyString,
    impactReviewApproach: nonEmptyString,
    traceabilityReference: nonEmptyString,
  }),
  commercialInformation: z.object({
    budget: nonEmptyString,
    paymentTerms: nonEmptyString,
    contractualTerms: nonEmptyString,
  }),
});

export const proposalJsonSchema = toGeminiJsonSchema(proposalResponseSchema);

function isVagueCriterion(text) {
  const cleaned = String(text || "").trim();
  if (cleaned.length < 12) return true;
  return VAGUE_CRITERIA_PATTERNS.some((pattern) => pattern.test(cleaned));
}

function normalizeScopeLabel(text) {
  return String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Validates all ID references, scope consistency, acceptance criteria specificity,
 * estimation alignment, and commercial anti-fabrication invariants.
 */
export function validateProposalOutput(input, proposal) {
  const issues = [];
  const categories = new Set();
  const paths = new Set();

  const recordIssue = (category, path, message) => {
    categories.add(category);
    paths.add(path);
    issues.push(message);
  };

  const confirmedIds = new Set(input.confirmedRequirements.map((r) => r.traceId));
  const unclearIds = new Set(input.unclearRequirements.map((r) => r.traceId));
  const missingIds = new Set(input.missingDecisions.map((d) => d.traceId));
  const questionIds = new Set(
    (input.clientQuestions || []).map((q) => q.traceId)
  );
  const validReqAndDecisionIds = new Set([
    ...confirmedIds,
    ...unclearIds,
    ...missingIds,
  ]);
  const validDeliverableIds = new Set(input.deliverables.map((d) => d.traceId));
  const validTaskIds = new Set(
    Array.isArray(input.estimation?.tasks)
      ? input.estimation.tasks.map((t) => t.id)
      : []
  );
  const allValidIds = new Set([
    ...validReqAndDecisionIds,
    ...validDeliverableIds,
    ...validTaskIds,
  ]);

  // C. Scope of Work — confirmed must only reference confirmed input IDs
  proposal.scopeOfWork.confirmedRequirements.forEach((entry, idx) => {
    if (!confirmedIds.has(entry.traceId)) {
      recordIssue(
        "REQ",
        `scopeOfWork.confirmedRequirements[${idx}].traceId`,
        `scopeOfWork.confirmedRequirements[${idx}] references "${entry.traceId}" which is not in confirmedRequirements (valid: ${[...confirmedIds].join(", ") || "none"})`
      );
    }
  });

  // Unclear / missing must never be promoted into confirmed scope
  proposal.scopeOfWork.unclearRequirementsRequiringConfirmation.forEach(
    (entry, idx) => {
      if (!unclearIds.has(entry.traceId) && !missingIds.has(entry.traceId)) {
        recordIssue(
          "REQ",
          `scopeOfWork.unclearRequirementsRequiringConfirmation[${idx}].traceId`,
          `scopeOfWork.unclearRequirementsRequiringConfirmation[${idx}] references invalid ID "${entry.traceId}" (must be an unclear or missing ID: ${[...unclearIds, ...missingIds].join(", ") || "none"})`
        );
      }
    }
  );

  // In-scope linkedRequirementIds must be valid confirmed IDs (never unclear/missing/invented/DEL/TASK/Q)
  proposal.scopeOfWork.inScope.forEach((entry, idx) => {
    for (const reqId of entry.linkedRequirementIds) {
      if (questionIds.has(reqId)) {
        recordIssue(
          "Q_MISPLACED",
          `scopeOfWork.inScope[${idx}].linkedRequirementIds`,
          `scopeOfWork.inScope[${idx}] placed client question ID "${reqId}" in linkedRequirementIds (only confirmed REQ IDs allowed)`
        );
      } else if (!validReqAndDecisionIds.has(reqId)) {
        recordIssue(
          "REQ",
          `scopeOfWork.inScope[${idx}].linkedRequirementIds`,
          `scopeOfWork.inScope[${idx}] references unknown requirement ID "${reqId}" (valid confirmed IDs: ${[...confirmedIds].join(", ") || "none"})`
        );
      } else if (!confirmedIds.has(reqId)) {
        recordIssue(
          "SCOPE",
          `scopeOfWork.inScope[${idx}].linkedRequirementIds`,
          `scopeOfWork.inScope[${idx}] promotes unresolved ID "${reqId}" into confirmed in-scope work`
        );
      }
    }
  });

  // Scope vs exclusion consistency
  const inScopeSet = new Set(
    proposal.scopeOfWork.inScope.map((entry) => normalizeScopeLabel(entry.item))
  );
  proposal.scopeOfWork.outOfScope.forEach((item, idx) => {
    if (inScopeSet.has(normalizeScopeLabel(item))) {
      recordIssue(
        "SCOPE",
        `scopeOfWork.outOfScope[${idx}]`,
        `scopeOfWork.outOfScope[${idx}] duplicates an item already listed in scopeOfWork.inScope`
      );
    }
  });

  // D. Deliverables ID integrity
  proposal.deliverables.forEach((del, idx) => {
    if (!validDeliverableIds.has(del.deliverableId)) {
      recordIssue(
        "DEL",
        `deliverables[${idx}].deliverableId`,
        `deliverables[${idx}] references unknown deliverableId "${del.deliverableId}" (valid: ${[...validDeliverableIds].join(", ") || "none"})`
      );
    }
    for (const reqId of del.linkedRequirementIds) {
      if (questionIds.has(reqId)) {
        recordIssue(
          "Q_MISPLACED",
          `deliverables[${idx}].linkedRequirementIds`,
          `deliverables[${idx}] placed client question ID "${reqId}" in linkedRequirementIds (only REQ/DEC IDs allowed)`
        );
      } else if (!validReqAndDecisionIds.has(reqId)) {
        recordIssue(
          "REQ",
          `deliverables[${idx}].linkedRequirementIds`,
          `deliverables[${idx}] (${del.deliverableId}) references unknown requirement ID "${reqId}" (valid: ${[...validReqAndDecisionIds].join(", ") || "none"})`
        );
      }
    }
  });

  // F. Timeline linkedTaskIds integrity
  proposal.timelineAndMilestones.milestones.forEach((milestone, idx) => {
    for (const taskId of milestone.linkedTaskIds) {
      if (!validTaskIds.has(taskId)) {
        recordIssue(
          "TASK",
          `timelineAndMilestones.milestones[${idx}].linkedTaskIds`,
          `timelineAndMilestones.milestones[${idx}] references invalid task ID "${taskId}" (valid: ${[...validTaskIds].join(", ") || "none — use [] when estimation is null"})`
        );
      }
    }
  });

  // G. Effort availability integrity when estimation is missing
  if (!input.estimation) {
    if (proposal.effortAndResources.availability !== "unavailable") {
      recordIssue(
        "ESTIMATION",
        "effortAndResources.availability",
        'effortAndResources.availability must be "unavailable" when no estimation data is supplied'
      );
    }
    if (proposal.timelineAndMilestones.isEstimated) {
      recordIssue(
        "ESTIMATION",
        "timelineAndMilestones.isEstimated",
        "timelineAndMilestones.isEstimated must be false when no estimation data is supplied"
      );
    }
    if (proposal.effortAndResources.roles.length > 0) {
      recordIssue(
        "ESTIMATION",
        "effortAndResources.roles",
        "effortAndResources.roles must be empty when no estimation data is supplied"
      );
    }
  }

  // I. Acceptance criteria specificity & link integrity
  if (
    proposal.acceptanceCriteria.length === 0 &&
    (input.confirmedRequirements.length > 0 || input.deliverables.length > 0)
  ) {
    recordIssue(
      "ACCEPTANCE",
      "acceptanceCriteria",
      "acceptanceCriteria must contain at least one measurable criterion when confirmed scope or deliverables exist"
    );
  }
  proposal.acceptanceCriteria.forEach((ac, idx) => {
    if (isVagueCriterion(ac.criterion)) {
      recordIssue(
        "ACCEPTANCE",
        `acceptanceCriteria[${idx}].criterion`,
        `acceptanceCriteria[${idx}] ("${ac.criterion}") is too vague; provide a measurable, testable condition`
      );
    }
    for (const linkedId of ac.linkedIds) {
      if (questionIds.has(linkedId)) {
        recordIssue(
          "Q_MISPLACED",
          `acceptanceCriteria[${idx}].linkedIds`,
          `acceptanceCriteria[${idx}] placed client question ID "${linkedId}" in linkedIds (only REQ/DEC/DEL/TASK IDs allowed)`
        );
      } else if (!allValidIds.has(linkedId)) {
        recordIssue(
          "REQ",
          `acceptanceCriteria[${idx}].linkedIds`,
          `acceptanceCriteria[${idx}] references unknown linkedId "${linkedId}" (valid: ${[...allValidIds].join(", ") || "none"})`
        );
      }
    }
  });

  if (issues.length > 0) {
    const categoryList = [...categories];
    const pathList = [...paths];
    return {
      ok: false,
      code: "INVALID_PROPOSAL_REFERENCES",
      categories: categoryList,
      paths: pathList,
      diagnosticSummary: `Proposal validation failed (${issues.length} issue(s)) in [${categoryList.join(", ")}] at ${pathList.slice(0, 6).join(", ")}`,
      feedback: `Proposal validation errors: ${issues.slice(0, 8).join("; ")}`,
    };
  }

  return { ok: true };
}
