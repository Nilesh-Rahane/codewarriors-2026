import { Router } from "express";
import { env } from "../config/env.js";
import { createRateLimiter } from "../middleware/rateLimiter.js";
import healthRoutes from "./healthRoutes.js";
import analyzeRoutes from "./analyzeRoutes.js";
import estimateRoutes from "./estimateRoutes.js";
import proposalRoutes from "./proposalRoutes.js";

const apiRouter = Router();

// Protect expensive Gemini-backed endpoints with a process-local rate limiter.
// /health is intentionally excluded so probes and uptime checks are never throttled.
export const aiRateLimiter = createRateLimiter({
  windowMs: env.rateLimitWindowMs,
  maxRequests: env.rateLimitMaxRequests,
  message:
    "Too many AI requests from this client. Please wait a moment and try again.",
});

apiRouter.use("/health", healthRoutes);
apiRouter.use("/analyze", aiRateLimiter, analyzeRoutes);
apiRouter.use("/estimate", aiRateLimiter, estimateRoutes);
apiRouter.use("/proposal", aiRateLimiter, proposalRoutes);

export default apiRouter;
