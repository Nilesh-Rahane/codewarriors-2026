import "dotenv/config";

const ALLOWED_NODE_ENVS = new Set(["development", "test", "production"]);

function parsePort(rawValue) {
  if (rawValue === undefined || rawValue === "") return 5000;

  const port = Number(rawValue);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `Invalid PORT value "${rawValue}". Expected an integer between 1 and 65535.`
    );
  }
  return port;
}

function parseNodeEnv(rawValue) {
  const value = (rawValue || "development").trim().toLowerCase();
  if (!ALLOWED_NODE_ENVS.has(value)) {
    throw new Error(
      `Invalid NODE_ENV value "${rawValue}". Expected one of: ${[
        ...ALLOWED_NODE_ENVS,
      ].join(", ")}.`
    );
  }
  return value;
}

export function parseAllowedOrigins(rawValue) {
  const fallback = ["http://localhost:5173"];
  if (!rawValue || rawValue.trim() === "") return fallback;

  const origins = rawValue
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) return fallback;

  const normalizedOrigins = [];
  for (const origin of origins) {
    if (origin === "*") {
      throw new Error(
        'Wildcard "*" is not allowed in CLIENT_URL. Specify exact http(s) origins.'
      );
    }

    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(
        `Invalid CLIENT_URL origin "${origin}". Expected a full http(s) origin.`
      );
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(
        `Invalid CLIENT_URL protocol for "${origin}". Only http and https are allowed.`
      );
    }
    normalizedOrigins.push(parsed.origin);
  }

  return [...new Set(normalizedOrigins)];
}

function parseBodyLimit(rawValue) {
  const value = (rawValue || "100kb").trim().toLowerCase();
  if (!/^\d+(b|kb|mb)$/.test(value)) {
    throw new Error(
      `Invalid JSON_BODY_LIMIT value "${rawValue}". Expected format like "100kb" or "1mb".`
    );
  }
  return value;
}

function parsePositiveInt(name, rawValue, fallback, min = 1, max = 1000000) {
  if (rawValue === undefined || rawValue === "") return fallback;

  const value = Number(rawValue);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(
      `Invalid ${name} value "${rawValue}". Expected an integer between ${min} and ${max}.`
    );
  }
  return value;
}

const nodeEnv = parseNodeEnv(process.env.NODE_ENV);
const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || "";
const geminiModel = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

export const env = Object.freeze({
  appName: "BriefReady",
  port: parsePort(process.env.PORT),
  nodeEnv,
  isProduction: nodeEnv === "production",
  allowedOrigins: parseAllowedOrigins(process.env.CLIENT_URL),
  jsonBodyLimit: parseBodyLimit(process.env.JSON_BODY_LIMIT),
  geminiApiKey,
  geminiModel,
  geminiTimeoutMs: parsePositiveInt(
    "GEMINI_TIMEOUT_MS",
    process.env.GEMINI_TIMEOUT_MS,
    30000,
    1000,
    120000
  ),
  geminiMaxOutputTokens: parsePositiveInt(
    "GEMINI_MAX_OUTPUT_TOKENS",
    process.env.GEMINI_MAX_OUTPUT_TOKENS,
    4096,
    256,
    16384
  ),
  geminiValidationRetries: parsePositiveInt(
    "GEMINI_VALIDATION_RETRIES",
    process.env.GEMINI_VALIDATION_RETRIES,
    1,
    0,
    3
  ),
  analyzeMaxLength: parsePositiveInt(
    "ANALYZE_MAX_LENGTH",
    process.env.ANALYZE_MAX_LENGTH,
    5000,
    100,
    50000
  ),
  aiStructuredMaxLength: parsePositiveInt(
    "AI_STRUCTURED_MAX_LENGTH",
    process.env.AI_STRUCTURED_MAX_LENGTH,
    20000,
    1000,
    100000
  ),
  rateLimitWindowMs: parsePositiveInt(
    "RATE_LIMIT_WINDOW_MS",
    process.env.RATE_LIMIT_WINDOW_MS,
    60000,
    1000,
    3600000
  ),
  rateLimitMaxRequests: parsePositiveInt(
    "RATE_LIMIT_MAX_REQUESTS",
    process.env.RATE_LIMIT_MAX_REQUESTS,
    15,
    1,
    1000
  ),
});
