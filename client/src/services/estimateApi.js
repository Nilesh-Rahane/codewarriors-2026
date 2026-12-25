export function resolveEstimateEndpoint(
  baseUrl = import.meta.env?.VITE_API_BASE_URL
) {
  const normalized =
    typeof baseUrl === "string" ? baseUrl.trim().replace(/\/+$/, "") : "";
  return `${normalized}/api/estimate`;
}

const ESTIMATE_ENDPOINT = resolveEstimateEndpoint();

export class EstimateApiError extends Error {
  constructor({ status = 0, code = "UNKNOWN_ERROR", message, retryable = true }) {
    super(message);
    this.name = "EstimateApiError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

function getFriendlyEstimateError(status, code, serverMessage) {
  switch (code) {
    case "VALIDATION_ERROR":
    case "INVALID_REQUEST":
      return (
        serverMessage ||
        "The reviewed project state could not be validated for estimation."
      );
    case "PAYLOAD_TOO_LARGE":
      return "The reviewed project data is too large to estimate in one request.";
    case "GEMINI_NOT_CONFIGURED":
      return "AI estimation is not configured on the server yet. Please add GEMINI_API_KEY to server/.env and restart the backend.";
    case "AI_QUOTA_EXCEEDED":
      return "The AI service rate limit or quota has been reached. Please wait a moment and try again.";
    case "AI_TIMEOUT":
      return "Estimation timed out while waiting for Gemini. Please try again.";
    case "AI_AUTH_ERROR":
      return "The server could not authenticate with the Gemini API. Please check the server API key configuration.";
    case "INVALID_AI_RESPONSE":
      return "The AI returned an invalid or unverifiable estimate (for example, unknown requirement IDs or invalid ranges). Please regenerate.";
    case "AI_UPSTREAM_ERROR":
    case "AI_SERVICE_ERROR":
    case "AI_SERVICE_UNAVAILABLE":
      return "The AI service is temporarily unavailable. Please try again shortly.";
    default:
      break;
  }

  if (status === 400) {
    return serverMessage || "Please review your project state and try again.";
  }
  if (status === 413) {
    return "The reviewed project data is too large to process.";
  }
  if (status === 429) {
    return "Too many AI requests right now. Please wait a moment and try again.";
  }
  if (status === 503) {
    return "The estimation service is currently unavailable. Please try again shortly.";
  }
  if (status === 504) {
    return "The estimation request timed out. Please try again.";
  }
  if (status >= 500) {
    return "Something went wrong on the server while generating the estimate.";
  }

  return "Unable to generate a project estimate right now. Please try again.";
}

export function isValidEstimateResponse(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  if (!data.complexity || typeof data.complexity !== "object") return false;
  if (!data.timeline || typeof data.timeline !== "object") return false;
  if (!data.effort || typeof data.effort !== "object") return false;
  if (!Array.isArray(data.tasks)) return false;
  if (!data.assumptionsAndRisks || typeof data.assumptionsAndRisks !== "object") {
    return false;
  }
  if (!Array.isArray(data.warnings)) return false;
  if (typeof data.disclaimer !== "string") return false;
  return true;
}

export async function generateProjectEstimateRequest(payload, { signal } = {}) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new EstimateApiError({
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Run requirement analysis first before generating an estimate.",
      retryable: false,
    });
  }

  let response;
  try {
    response = await fetch(ESTIMATE_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }
    throw new EstimateApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message:
        "Could not reach the BriefReady backend service. Please try again in a moment.",
      retryable: true,
    });
  }

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const code = body?.error?.code || "API_ERROR";
    const safeServerMessage =
      response.status === 400 && typeof body?.error?.message === "string"
        ? body.error.message
        : null;

    throw new EstimateApiError({
      status: response.status,
      code,
      message: getFriendlyEstimateError(response.status, code, safeServerMessage),
      retryable:
        response.status !== 400 &&
        response.status !== 413 &&
        code !== "GEMINI_NOT_CONFIGURED",
    });
  }

  if (!isValidEstimateResponse(body)) {
    throw new EstimateApiError({
      status: 502,
      code: "INVALID_AI_RESPONSE",
      message:
        "Received an unexpected response format from the estimation API. Please try again.",
      retryable: true,
    });
  }

  return body;
}
