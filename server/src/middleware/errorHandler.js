import { env } from "../config/env.js";

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = Number(err.statusCode || err.status) || 500;
  let code = err.code || "INTERNAL_SERVER_ERROR";
  let message = "Internal server error";

  // Handle malformed JSON payloads rejected by express.json()
  if (err instanceof SyntaxError && statusCode === 400 && "body" in err) {
    code = "INVALID_JSON";
    message = "Malformed JSON in request body.";
  } else if (err.type === "entity.too.large" || statusCode === 413) {
    statusCode = 413;
    code = "PAYLOAD_TOO_LARGE";
    message = `Request body exceeds the maximum allowed size (${env.jsonBodyLimit}).`;
  } else if (statusCode >= 400 && statusCode < 500) {
    code = err.code || "BAD_REQUEST";
    message = err.message || "Bad request.";
  } else if (err.name === "AppError") {
    // Explicit operational errors (e.g. 502/503/504) carry safe user-facing messages
    code = err.code || "SERVICE_ERROR";
    message = err.message || "Service error.";
  } else if (!env.isProduction && err.message) {
    message = err.message;
  }

  if (statusCode >= 500) {
    console.error(
      `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${statusCode} (${code})`
    );
  }

  const payload = {
    error: {
      code,
      message,
    },
  };

  if (err.details !== undefined && (statusCode < 500 || !env.isProduction)) {
    payload.error.details = err.details;
  }

  if (!env.isProduction && err.stack && statusCode >= 500 && err.name !== "AppError") {
    payload.error.stack = err.stack;
  }

  return res.status(statusCode).json(payload);
}
