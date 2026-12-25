import { z } from "zod";
import { env } from "../config/env.js";
import { toGeminiJsonSchema } from "../services/geminiService.js";
import { prioritySchema } from "./analysisSchema.js";

const nonEmptyString = z.string().trim().min(1, "Field cannot be empty.");
const confidenceSchema = z.enum(["Low", "Medium", "High"]);
const complexityLevelSchema = z.enum(["Low", "Medium", "High"]);
const durationUnitSchema = z.enum(["days", "weeks"]);
const taskIdSchema = z
  .string()
  .trim()
  .regex(/^TASK-[1-9]\d*$/, 'Task ID must follow the format "TASK-1", "TASK-2", etc.');

const reviewedItemBase = {
  traceId: nonEmptyString,
  evidence: z.string().nullable().optional(),
  userNote: z.string().nullable().optional(),
  isUserCorrected: z.boolean().optional(),
  originalStatus: z.enum(["confirmed", "unclear", "missing"]).optional(),
};

const estimateConfirmedItemSchema = z.object({
  ...reviewedItemBase,
  requirement: nonEmptyString,
  priority: prioritySchema.nullable().optional(),
});

const estimateUnclearItemSchema = z.object({
  ...reviewedItemBase,
  requirement: nonEmptyString,
  whyUnclear: z.string().nullable().optional(),
});

const estimateMissingItemSchema = z.object({
  ...reviewedItemBase,
  decision: nonEmptyString,
  importance: prioritySchema.nullable().optional(),
  reason: z.string().nullable().optional(),
});

const estimateDeliverableItemSchema = z.object({
  traceId: nonEmptyString,
  item: nonEmptyString,
  completed: z.boolean().optional(),
});

export const estimateRequestSchema = z
  .object({
    projectTitle: nonEmptyString.max(300, "Project title is too long."),
    summary: z.string().trim().max(2000, "Project summary is too long.").optional().default(""),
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
    confirmedRequirements: z.array(estimateConfirmedItemSchema).max(100).default([]),
    unclearRequirements: z.array(estimateUnclearItemSchema).max(100).default([]),
    missingDecisions: z.array(estimateMissingItemSchema).max(100).default([]),
    deliverables: z.array(estimateDeliverableItemSchema).max(100).default([]),
  })
  .superRefine((data, ctx) => {
    const seenIds = new Set();
    const groups = [
      ["confirmedRequirements", data.confirmedRequirements],
      ["unclearRequirements", data.unclearRequirements],
      ["missingDecisions", data.missingDecisions],
      ["deliverables", data.deliverables],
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

    const totalItems =
      data.confirmedRequirements.length +
      data.unclearRequirements.length +
      data.missingDecisions.length +
      data.deliverables.length;

    if (totalItems === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmedRequirements"],
        message:
          "At least one requirement, missing decision, or deliverable is required to generate an estimate.",
      });
    }

    const serializedLength = JSON.stringify(data).length;
    if (serializedLength > env.aiStructuredMaxLength) {
      ctx.addIssue({
        code: "custom",
        path: [],
        message: `Structured estimation input exceeds the maximum allowed size of ${env.aiStructuredMaxLength} characters.`,
      });
    }
  });

export const timelinePhaseSchema = z.object({
  name: nonEmptyString,
  minDuration: z.number().positive(),
  maxDuration: z.number().positive(),
  description: nonEmptyString,
});

export const effortRoleSchema = z.object({
  role: nonEmptyString,
  minHours: z.number().positive(),
  maxHours: z.number().positive(),
  focus: nonEmptyString,
});

export const estimateTaskSchema = z.object({
  id: taskIdSchema,
  title: nonEmptyString,
  description: nonEmptyString,
  minHours: z.number().positive(),
  maxHours: z.number().positive(),
  linkedRequirementIds: z.array(nonEmptyString),
  linkedDeliverableIds: z.array(nonEmptyString),
  dependsOn: z.array(taskIdSchema),
  priority: prioritySchema,
  confidence: confidenceSchema,
});

export const estimateRiskSchema = z.object({
  risk: nonEmptyString,
  impact: prioritySchema,
  mitigation: nonEmptyString,
});

export const estimateWarningSchema = z.object({
  severity: prioritySchema,
  message: nonEmptyString,
  relatedIds: z.array(nonEmptyString),
});

export const estimateResponseSchema = z.object({
  complexity: z.object({
    level: complexityLevelSchema,
    explanation: nonEmptyString,
    factors: z.array(nonEmptyString),
    confidence: confidenceSchema,
  }),
  timeline: z.object({
    minDuration: z.number().positive(),
    maxDuration: z.number().positive(),
    unit: durationUnitSchema,
    phases: z.array(timelinePhaseSchema),
    assumptions: z.array(nonEmptyString),
    increaseFactors: z.array(nonEmptyString),
    decreaseFactors: z.array(nonEmptyString),
  }),
  effort: z.object({
    minHours: z.number().positive(),
    maxHours: z.number().positive(),
    roles: z.array(effortRoleSchema),
    basis: nonEmptyString,
  }),
  tasks: z.array(estimateTaskSchema),
  assumptionsAndRisks: z.object({
    confirmedFacts: z.array(nonEmptyString),
    estimationAssumptions: z.array(nonEmptyString),
    unresolvedDecisions: z.array(nonEmptyString),
    risks: z.array(estimateRiskSchema),
  }),
  warnings: z.array(estimateWarningSchema),
  disclaimer: nonEmptyString,
});

export const estimateJsonSchema = toGeminiJsonSchema(estimateResponseSchema);

function hasDependencyCycle(tasks) {
  const depsById = new Map(tasks.map((t) => [t.id, t.dependsOn]));
  const state = new Map(); // 0=unvisited, 1=visiting, 2=done

  function dfs(id) {
    const current = state.get(id) || 0;
    if (current === 1) return id;
    if (current === 2) return null;

    state.set(id, 1);
    for (const dep of depsById.get(id) || []) {
      const cycleAt = dfs(dep);
      if (cycleAt) return cycleAt;
    }
    state.set(id, 2);
    return null;
  }

  for (const task of tasks) {
    const cycleAt = dfs(task.id);
    if (cycleAt) return cycleAt;
  }
  return null;
}

/**
 * Validates numeric ranges, ID references against supplied input, dependency
 * integrity, and acyclicity. Never silently rewrites or fabricates IDs.
 */
export function validateEstimationOutput(input, estimate) {
  const issues = [];

  if (estimate.timeline.minDuration > estimate.timeline.maxDuration) {
    issues.push(
      `timeline.minDuration (${estimate.timeline.minDuration}) exceeds maxDuration (${estimate.timeline.maxDuration})`
    );
  }
  estimate.timeline.phases.forEach((phase, idx) => {
    if (phase.minDuration > phase.maxDuration) {
      issues.push(
        `timeline.phases[${idx}] minDuration (${phase.minDuration}) exceeds maxDuration (${phase.maxDuration})`
      );
    }
  });

  if (estimate.effort.minHours > estimate.effort.maxHours) {
    issues.push(
      `effort.minHours (${estimate.effort.minHours}) exceeds maxHours (${estimate.effort.maxHours})`
    );
  }
  estimate.effort.roles.forEach((role, idx) => {
    if (role.minHours > role.maxHours) {
      issues.push(
        `effort.roles[${idx}] minHours (${role.minHours}) exceeds maxHours (${role.maxHours})`
      );
    }
  });

  const validRequirementIds = new Set([
    ...input.confirmedRequirements.map((r) => r.traceId),
    ...input.unclearRequirements.map((r) => r.traceId),
    ...input.missingDecisions.map((r) => r.traceId),
  ]);
  const validDeliverableIds = new Set(input.deliverables.map((d) => d.traceId));

  const taskIds = new Set();
  estimate.tasks.forEach((task, idx) => {
    if (taskIds.has(task.id)) {
      issues.push(`tasks[${idx}] duplicate id "${task.id}"`);
    }
    taskIds.add(task.id);

    if (task.minHours > task.maxHours) {
      issues.push(
        `tasks[${idx}] (${task.id}) minHours (${task.minHours}) exceeds maxHours (${task.maxHours})`
      );
    }
  });

  estimate.tasks.forEach((task, idx) => {
    for (const reqId of task.linkedRequirementIds) {
      if (!validRequirementIds.has(reqId)) {
        issues.push(
          `tasks[${idx}] (${task.id}) references unknown requirement/decision ID "${reqId}"`
        );
      }
    }
    for (const delId of task.linkedDeliverableIds) {
      if (!validDeliverableIds.has(delId)) {
        issues.push(
          `tasks[${idx}] (${task.id}) references unknown deliverable ID "${delId}"`
        );
      }
    }
    for (const depId of task.dependsOn) {
      if (depId === task.id) {
        issues.push(`tasks[${idx}] (${task.id}) cannot depend on itself`);
      } else if (!taskIds.has(depId)) {
        issues.push(
          `tasks[${idx}] (${task.id}) depends on unknown task ID "${depId}"`
        );
      }
    }
  });

  if (issues.length === 0) {
    const cycleNode = hasDependencyCycle(estimate.tasks);
    if (cycleNode) {
      issues.push(`Circular task dependency detected involving "${cycleNode}"`);
    }
  }

  const allValidIds = new Set([
    ...validRequirementIds,
    ...validDeliverableIds,
    ...taskIds,
  ]);
  estimate.warnings.forEach((warning, idx) => {
    for (const relId of warning.relatedIds) {
      if (!allValidIds.has(relId)) {
        issues.push(
          `warnings[${idx}] references unknown ID "${relId}"`
        );
      }
    }
  });

  if (issues.length > 0) {
    return {
      ok: false,
      code: "INVALID_ESTIMATE_REFERENCES",
      feedback: `Estimation validation errors: ${issues.slice(0, 8).join("; ")}`,
    };
  }

  return { ok: true };
}
