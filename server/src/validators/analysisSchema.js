import { z } from "zod";
import { env } from "../config/env.js";

const nonEmptyString = z.string().trim().min(1, "Field cannot be empty.");

export const prioritySchema = z.enum(["High", "Medium", "Low"]);

export const confirmedRequirementSchema = z.object({
  requirement: nonEmptyString,
  evidence: nonEmptyString,
  priority: prioritySchema,
});

export const unclearRequirementSchema = z.object({
  requirement: nonEmptyString,
  evidence: nonEmptyString,
  whyUnclear: nonEmptyString,
});

export const missingDecisionSchema = z.object({
  decision: nonEmptyString,
  importance: prioritySchema,
  reason: nonEmptyString,
});

export const deliverableSchema = z.object({
  item: nonEmptyString,
  completed: z.boolean(),
});

export const clientQuestionSchema = z.object({
  question: nonEmptyString,
  priority: prioritySchema,
  reason: nonEmptyString,
});

export const analysisResponseSchema = z.object({
  projectTitle: nonEmptyString,
  summary: nonEmptyString,
  confirmedRequirements: z.array(confirmedRequirementSchema),
  unclearRequirements: z.array(unclearRequirementSchema),
  missingDecisions: z.array(missingDecisionSchema),
  deliverables: z.array(deliverableSchema),
  clientQuestions: z.array(clientQuestionSchema),
  draftBrief: nonEmptyString,
});

export const analyzeRequestSchema = z.object({
  request: z
    .string({
      error: (issue) =>
        issue.input === undefined
          ? 'The "request" field is required.'
          : 'The "request" field must be a string.',
    })
    .trim()
    .min(1, "Project request cannot be empty or whitespace-only.")
    .max(
      env.analyzeMaxLength,
      `Project request exceeds the maximum allowed length of ${env.analyzeMaxLength} characters.`
    ),
});

function buildGeminiJsonSchema() {
  const schema = z.toJSONSchema(analysisResponseSchema);
  // Strip JSON Schema meta keyword not needed inside Gemini response_format.schema
  delete schema.$schema;
  return schema;
}

export const analysisJsonSchema = buildGeminiJsonSchema();

function normalizeForQuoteMatch(text) {
  return text
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function validateEvidenceQuotations(originalRequest, analysis) {
  const normalizedSource = normalizeForQuoteMatch(originalRequest);
  const invalidQuotes = [];

  analysis.confirmedRequirements.forEach((entry, index) => {
    const normalizedQuote = normalizeForQuoteMatch(entry.evidence);
    if (!normalizedQuote || !normalizedSource.includes(normalizedQuote)) {
      invalidQuotes.push({
        section: "confirmedRequirements",
        index,
        evidence: entry.evidence,
      });
    }
  });

  analysis.unclearRequirements.forEach((entry, index) => {
    const normalizedQuote = normalizeForQuoteMatch(entry.evidence);
    if (!normalizedQuote || !normalizedSource.includes(normalizedQuote)) {
      invalidQuotes.push({
        section: "unclearRequirements",
        index,
        evidence: entry.evidence,
      });
    }
  });

  return {
    valid: invalidQuotes.length === 0,
    invalidQuotes,
  };
}
