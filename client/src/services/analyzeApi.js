export const MAX_REQUEST_LENGTH = 5000;

export function resolveAnalyzeEndpoint(
  baseUrl = import.meta.env?.VITE_API_BASE_URL
) {
  const normalized =
    typeof baseUrl === "string" ? baseUrl.trim().replace(/\/+$/, "") : "";
  return `${normalized}/api/analyze`;
}

const ANALYZE_ENDPOINT = resolveAnalyzeEndpoint();

export class AnalysisApiError extends Error {
  constructor({ status = 0, code = "UNKNOWN_ERROR", message, retryable = true }) {
    super(message);
    this.name = "AnalysisApiError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

function getFriendlyErrorMessage(status, code, serverMessage) {
  switch (code) {
    case "VALIDATION_ERROR":
    case "INVALID_REQUEST":
      return (
        serverMessage ||
        "Please enter a valid project request before analyzing (up to 5,000 characters)."
      );
    case "INVALID_JSON":
      return "The request could not be processed. Please try submitting again.";
    case "PAYLOAD_TOO_LARGE":
      return "Your request is too large to process. Please shorten it and try again.";
    case "GEMINI_NOT_CONFIGURED":
      return "AI analysis is not configured on the server yet. Please add GEMINI_API_KEY to server/.env and restart the backend.";
    case "AI_QUOTA_EXCEEDED":
      return "The AI service rate limit or quota has been reached. Please wait a moment and try again.";
    case "AI_TIMEOUT":
      return "Analysis timed out while waiting for Gemini. Please try again with the same or a shorter request.";
    case "AI_AUTH_ERROR":
      return "The server could not authenticate with the Gemini API. Please check the server API key configuration.";
    case "INVALID_AI_RESPONSE":
      return "The AI returned an incomplete or unverifiable response. Please try analyzing again.";
    case "AI_UPSTREAM_ERROR":
    case "AI_SERVICE_ERROR":
      return "The AI service is temporarily unavailable. Please try again shortly.";
    default:
      break;
  }

  if (status === 400) {
    return (
      serverMessage ||
      "Please check your project request and try again."
    );
  }
  if (status === 413) {
    return "Your request is too large to process. Please shorten it and try again.";
  }
  if (status === 429) {
    return "Too many requests right now. Please wait a moment and try again.";
  }
  if (status === 503) {
    return "The analysis service is currently unavailable. Please verify backend configuration.";
  }
  if (status === 504) {
    return "The request timed out. Please try again.";
  }
  if (status >= 500) {
    return "Something went wrong on the server while analyzing your request. Please try again.";
  }

  return "Unable to complete analysis right now. Please try again.";
}

function isValidAnalysisResponse(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  if (typeof data.projectTitle !== "string" || typeof data.summary !== "string") {
    return false;
  }
  if (typeof data.draftBrief !== "string") return false;

  const arrayKeys = [
    "confirmedRequirements",
    "unclearRequirements",
    "missingDecisions",
    "deliverables",
    "clientQuestions",
  ];
  return arrayKeys.every((key) => Array.isArray(data[key]));
}

export async function analyzeProjectRequest(rawText, { signal } = {}) {
  const trimmed = typeof rawText === "string" ? rawText.trim() : "";

  if (trimmed.length === 0) {
    throw new AnalysisApiError({
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Please enter a project request before clicking Analyze.",
      retryable: false,
    });
  }

  if (rawText.length > MAX_REQUEST_LENGTH) {
    throw new AnalysisApiError({
      status: 400,
      code: "VALIDATION_ERROR",
      message: `Project request must be ${MAX_REQUEST_LENGTH.toLocaleString()} characters or fewer.`,
      retryable: false,
    });
  }

  let response;
  try {
    response = await fetch(ANALYZE_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ request: rawText }),
      signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }
    throw new AnalysisApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message:
        "Could not reach the BriefReady backend service. Please try again in a moment.",
      retryable: true,
    });
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const code = payload?.error?.code || "API_ERROR";
    // Only surface backend message for explicit client validation errors
    const safeServerMessage =
      response.status === 400 && typeof payload?.error?.message === "string"
        ? payload.error.message
        : null;

    throw new AnalysisApiError({
      status: response.status,
      code,
      message: getFriendlyErrorMessage(response.status, code, safeServerMessage),
      retryable:
        response.status !== 400 &&
        response.status !== 413 &&
        code !== "GEMINI_NOT_CONFIGURED",
    });
  }

  if (!isValidAnalysisResponse(payload)) {
    throw new AnalysisApiError({
      status: 502,
      code: "INVALID_AI_RESPONSE",
      message:
        "Received an unexpected response format from the analysis API. Please try again.",
      retryable: true,
    });
  }

  return payload;
}
