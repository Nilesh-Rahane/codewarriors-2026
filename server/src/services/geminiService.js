import { z } from "zod";
import { env } from "../config/env.js";
import { getGeminiClient } from "../config/gemini.js";
import { AppError } from "../utils/AppError.js";

/**
 * Converts a Zod v4 schema into a Gemini-compatible JSON Schema
 * by stripping the top-level $schema meta keyword.
 */
export function toGeminiJsonSchema(zodSchema) {
  const schema = z.toJSONSchema(zodSchema);
  delete schema.$schema;
  return schema;
}

/**
 * Converts literal escaped CRLF (\r\n) and LF (\n) sequences into real newlines
 * while leaving actual newline characters and non-string values untouched.
 */
export function normalizeEscapedNewlines(value) {
  if (typeof value !== "string") return value;
  return value.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n");
}

export function sanitizeErrorMessage(rawMessage, secretKey = env.geminiApiKey) {
  let text = String(rawMessage || "Unknown upstream error");
  if (secretKey) {
    const escaped = secretKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(escaped, "g"), "[REDACTED]");
  }
  text = text
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(/\bAIza[0-9A-Za-z_-]{10,}\b/g, "[REDACTED]")
    .replace(/\bAQ\.[0-9A-Za-z._-]{10,}\b/g, "[REDACTED]")
    .replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/\s+/g, " ")
    .trim();

  return text.slice(0, 300);
}

export function extractErrorDiagnostics(error, model) {
  const rawStatus =
    error?.status ?? error?.statusCode ?? error?.rawResponse?.status;
  const upstreamStatus =
    Number.isInteger(Number(rawStatus)) && Number(rawStatus) > 0
      ? Number(rawStatus)
      : null;

  let upstreamCode =
    error?.error?.error?.code || error?.error?.code || error?.code || null;
  let deepestCauseMessage = null;

  let current = error?.cause;
  for (let depth = 0; current && depth < 6; depth++) {
    if (!upstreamCode && current?.code) {
      upstreamCode = String(current.code);
    }
    if (current?.message) {
      deepestCauseMessage = String(current.message);
    }
    current = current.cause;
  }

  const rawMessage =
    error?.error?.error?.message ||
    error?.message ||
    deepestCauseMessage ||
    "Unknown upstream error";

  const combinedMessage =
    deepestCauseMessage && !String(rawMessage).includes(deepestCauseMessage)
      ? `${rawMessage} (${deepestCauseMessage})`
      : rawMessage;

  return {
    model,
    upstreamStatus,
    upstreamCode: upstreamCode ? String(upstreamCode) : null,
    upstreamMessage: sanitizeErrorMessage(combinedMessage),
  };
}

function logUpstreamFailure(diagnostics, appError) {
  console.error(
    "[Gemini Diagnostic]",
    JSON.stringify({
      model: diagnostics.model,
      appCode: appError.code,
      upstreamStatus: diagnostics.upstreamStatus,
      upstreamCode: diagnostics.upstreamCode,
      upstreamMessage: diagnostics.upstreamMessage,
    })
  );
}

export function mapGeminiError(error, model = env.geminiModel) {
  if (error instanceof AppError) return error;

  const diag = extractErrorDiagnostics(error, model);
  const status = diag.upstreamStatus;
  const name = error?.name || "";
  const code = String(diag.upstreamCode || "");
  const message = diag.upstreamMessage;

  let appError;

  if (
    status === 429 ||
    /RESOURCE_EXHAUSTED|quota|rate limit/i.test(`${code} ${message}`)
  ) {
    appError = new AppError(
      429,
      "AI_QUOTA_EXCEEDED",
      "Gemini API rate limit or quota exceeded. Please try again later."
    );
  } else if (
    status === 408 ||
    status === 504 ||
    name === "AbortError" ||
    name === "RequestTimeoutError" ||
    name === "ContinuationInterruptedError" ||
    /DEADLINE_EXCEEDED|ETIMEDOUT|timeout|timed out/i.test(`${code} ${name} ${message}`)
  ) {
    appError = new AppError(
      504,
      "AI_TIMEOUT",
      "The analysis request timed out while waiting for Gemini. Please try again."
    );
  } else if (
    status === 401 ||
    status === 403 ||
    /UNAUTHENTICATED|PERMISSION_DENIED|API_KEY_INVALID|invalid api key/i.test(
      `${code} ${message}`
    )
  ) {
    appError = new AppError(
      502,
      "AI_AUTH_ERROR",
      "Server authentication with the Gemini API failed. Verify GEMINI_API_KEY configuration."
    );
  } else if (
    status === 503 ||
    /service_unavailable|UNAVAILABLE|high demand/i.test(`${code} ${message}`)
  ) {
    appError = new AppError(
      503,
      "AI_SERVICE_UNAVAILABLE",
      "The Gemini model is temporarily unavailable due to high demand. Please try again shortly."
    );
  } else if (status !== null && status >= 400 && status < 500) {
    appError = new AppError(
      502,
      "AI_UPSTREAM_ERROR",
      "The Gemini API rejected the analysis request."
    );
  } else {
    appError = new AppError(
      502,
      "AI_SERVICE_ERROR",
      "Failed to complete requirement analysis due to an upstream AI service error."
    );
  }

  logUpstreamFailure(diag, appError);
  return appError;
}

function logValidationFailure(model, failure, attempts) {
  console.error(
    "[Gemini Validation Diagnostic]",
    JSON.stringify({
      model,
      appCode: "INVALID_AI_RESPONSE",
      validationCode: failure?.code || "UNKNOWN_VALIDATION_FAILURE",
      attempts,
      categories: Array.isArray(failure?.categories)
        ? failure.categories.slice(0, 8)
        : [],
      paths: Array.isArray(failure?.paths) ? failure.paths.slice(0, 8) : [],
      summary: sanitizeErrorMessage(
        failure?.diagnosticSummary ||
          failure?.feedback ||
          "Structured validation failed."
      ),
    })
  );
}

function extractRawOutputText(interaction) {
  if (typeof interaction?.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  return null;
}

function validateStructuredPayload(rawText, schema, validateResult, interaction) {
  if (interaction?.status === "incomplete") {
    return {
      ok: false,
      feedback:
        "The previous JSON output was truncated before completion. Regenerate a more concise, complete JSON response matching the schema.",
      diagnosticSummary: "Upstream interaction status was incomplete (possible max_output_tokens truncation).",
      categories: ["TRUNCATED"],
      paths: [],
      code: "TRUNCATED_AI_RESPONSE",
    };
  }

  let json;
  try {
    json = JSON.parse(rawText);
  } catch {
    const looksTruncated = rawText.startsWith("{") && !rawText.endsWith("}");
    return {
      ok: false,
      feedback: looksTruncated
        ? "The previous JSON output was incomplete or truncated. Regenerate a concise, complete JSON object matching the schema."
        : "The response was not valid JSON.",
      diagnosticSummary: looksTruncated
        ? "Output JSON appeared truncated before closing brace."
        : "Response could not be parsed as JSON.",
      categories: [looksTruncated ? "TRUNCATED" : "JSON"],
      paths: [],
      code: looksTruncated ? "TRUNCATED_AI_RESPONSE" : "INVALID_AI_JSON",
    };
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const paths = parsed.error.issues
      .slice(0, 8)
      .map((issue) => issue.path.join(".") || "root");
    const issueSummary = parsed.error.issues
      .slice(0, 6)
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ");
    return {
      ok: false,
      feedback: `Schema validation errors: ${issueSummary}`,
      diagnosticSummary: `Zod schema validation failed at ${paths.join(", ")}`,
      categories: ["SCHEMA"],
      paths,
      code: "INVALID_AI_SCHEMA",
    };
  }

  if (typeof validateResult === "function") {
    const domainCheck = validateResult(parsed.data);
    if (!domainCheck?.ok) {
      return {
        ok: false,
        feedback: domainCheck?.feedback || "Domain validation failed.",
        diagnosticSummary:
          domainCheck?.diagnosticSummary ||
          domainCheck?.feedback ||
          "Domain validation failed.",
        categories: Array.isArray(domainCheck?.categories)
          ? domainCheck.categories
          : ["DOMAIN"],
        paths: Array.isArray(domainCheck?.paths) ? domainCheck.paths : [],
        code: domainCheck?.code || "INVALID_AI_DOMAIN",
      };
    }
  }

  return { ok: true, data: parsed.data };
}

/**
 * Shared structured-JSON execution helper for Gemini-powered BriefReady services.
 * Preserves store: false, disables SDK auto-retry (avoiding @google/genai 3.12.0
 * Undici Request.clone() crash), enforces Zod validation + optional domain checks,
 * retries malformed responses up to maxRetries times, and never returns fake fallbacks.
 */
export async function generateStructuredJson({
  systemInstruction,
  prompt,
  buildRetryPrompt,
  schema,
  jsonSchema,
  validateResult,
  client,
  model = env.geminiModel,
  timeoutMs = env.geminiTimeoutMs,
  maxOutputTokens = env.geminiMaxOutputTokens,
  maxRetries = env.geminiValidationRetries,
  invalidResponseMessage = "The AI returned an invalid or unverifiable analysis response. Please try again.",
}) {
  const geminiClient = client ?? getGeminiClient();
  const effectiveJsonSchema = jsonSchema ?? toGeminiJsonSchema(schema);
  const safeMaxTokens = Math.min(Math.max(Number(maxOutputTokens) || 4096, 256), 16384);
  const safeTimeoutMs = Math.min(Math.max(Number(timeoutMs) || 30000, 1000), 120000);
  const rawRetries = Number(maxRetries);
  const safeRetries = Number.isFinite(rawRetries)
    ? Math.min(Math.max(Math.trunc(rawRetries), 0), 3)
    : 1;

  let retryFeedback = null;
  let lastValidationFailure = null;

  for (let attempt = 0; attempt <= safeRetries; attempt++) {
    const input =
      retryFeedback && typeof buildRetryPrompt === "function"
        ? buildRetryPrompt(retryFeedback)
        : retryFeedback
          ? `${prompt}\n\nPREVIOUS OUTPUT VALIDATION FAILED:\n${retryFeedback}\nRegenerate strictly valid JSON fixing every issue above.`
          : prompt;

    let interaction;
    try {
      interaction = await geminiClient.interactions.create(
        {
          model,
          system_instruction: systemInstruction,
          input,
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: effectiveJsonSchema,
          },
          generation_config: {
            max_output_tokens: safeMaxTokens,
          },
        },
        {
          timeout_ms: safeTimeoutMs,
          // Disable SDK retry to avoid @google/genai 3.12.0 Undici Request.clone() crash
          // ("TypeError: unusable") masking upstream 429/503 errors.
          retries: { strategy: "none" },
        }
      );
    } catch (error) {
      throw mapGeminiError(error, model);
    }

    const rawText = extractRawOutputText(interaction);
    if (!rawText) {
      lastValidationFailure = {
        code: "EMPTY_AI_RESPONSE",
        feedback: "The model returned an empty response.",
        diagnosticSummary: "Upstream interaction returned empty output_text.",
        categories: ["EMPTY"],
        paths: [],
      };
      retryFeedback = lastValidationFailure.feedback;
      continue;
    }

    const validation = validateStructuredPayload(
      rawText,
      schema,
      validateResult,
      interaction
    );
    if (validation.ok) {
      return validation.data;
    }

    lastValidationFailure = validation;
    retryFeedback = validation.feedback;
  }

  logValidationFailure(model, lastValidationFailure, safeRetries + 1);

  throw new AppError(
    502,
    "INVALID_AI_RESPONSE",
    invalidResponseMessage,
    env.isProduction
      ? undefined
      : {
          reason: lastValidationFailure?.code,
          categories: lastValidationFailure?.categories || [],
          paths: lastValidationFailure?.paths || [],
        }
  );
}
