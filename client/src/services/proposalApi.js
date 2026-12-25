export function resolveProposalEndpoint(
  baseUrl = import.meta.env?.VITE_API_BASE_URL
) {
  const normalized =
    typeof baseUrl === "string" ? baseUrl.trim().replace(/\/+$/, "") : "";
  return `${normalized}/api/proposal`;
}

const PROPOSAL_ENDPOINT = resolveProposalEndpoint();

export class ProposalApiError extends Error {
  constructor({ status = 0, code = "UNKNOWN_ERROR", message, retryable = true }) {
    super(message);
    this.name = "ProposalApiError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

function getFriendlyProposalError(status, code, serverMessage) {
  switch (code) {
    case "VALIDATION_ERROR":
    case "INVALID_REQUEST":
      return (
        serverMessage ||
        "The current project state could not be validated for proposal generation."
      );
    case "PAYLOAD_TOO_LARGE":
      return "The project data is too large to generate a proposal in one request.";
    case "GEMINI_NOT_CONFIGURED":
      return "AI proposal generation is not configured on the server yet. Please add GEMINI_API_KEY to server/.env and restart the backend.";
    case "AI_QUOTA_EXCEEDED":
      return "The AI service rate limit or quota has been reached. Please wait a moment and try again.";
    case "AI_TIMEOUT":
      return "Proposal generation timed out while waiting for Gemini. Please try again.";
    case "AI_AUTH_ERROR":
      return "The server could not authenticate with the Gemini API. Please check the server API key configuration.";
    case "INVALID_AI_RESPONSE":
      return "The AI returned an invalid or unverifiable proposal (such as unknown IDs or vague acceptance criteria). Please regenerate.";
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
    return "The project data is too large to process.";
  }
  if (status === 429) {
    return "Too many AI requests right now. Please wait a moment and try again.";
  }
  if (status === 503) {
    return "The proposal service is currently unavailable. Please try again shortly.";
  }
  if (status === 504) {
    return "The proposal request timed out. Please try again.";
  }
  if (status >= 500) {
    return "Something went wrong on the server while generating the proposal.";
  }

  return "Unable to generate the proposal right now. Please try again.";
}

export function isValidProposalResponse(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const requiredObjects = [
    "projectOverview",
    "projectObjectives",
    "scopeOfWork",
    "implementationApproach",
    "timelineAndMilestones",
    "effortAndResources",
    "assumptionsAndConstraints",
    "clientResponsibilities",
    "changeManagement",
    "commercialInformation",
  ];
  if (
    !requiredObjects.every(
      (key) => data[key] && typeof data[key] === "object" && !Array.isArray(data[key])
    )
  ) {
    return false;
  }
  if (!Array.isArray(data.deliverables)) return false;
  if (!Array.isArray(data.acceptanceCriteria)) return false;
  return true;
}

export async function generateProjectProposalRequest(payload, { signal } = {}) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new ProposalApiError({
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Run requirement analysis first before generating a proposal.",
      retryable: false,
    });
  }

  let response;
  try {
    response = await fetch(PROPOSAL_ENDPOINT, {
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
    throw new ProposalApiError({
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

    throw new ProposalApiError({
      status: response.status,
      code,
      message: getFriendlyProposalError(response.status, code, safeServerMessage),
      retryable:
        response.status !== 400 &&
        response.status !== 413 &&
        code !== "GEMINI_NOT_CONFIGURED",
    });
  }

  if (!isValidProposalResponse(body)) {
    throw new ProposalApiError({
      status: 502,
      code: "INVALID_AI_RESPONSE",
      message:
        "Received an unexpected response format from the proposal API. Please try again.",
      retryable: true,
    });
  }

  return body;
}
