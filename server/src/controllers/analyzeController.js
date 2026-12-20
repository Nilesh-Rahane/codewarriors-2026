import { AppError } from "../utils/AppError.js";
import { analyzeRequestSchema } from "../validators/analysisSchema.js";
import { analyzeProjectRequest } from "../services/requirementAnalysisService.js";

export async function analyzeRequest(req, res, next) {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      throw new AppError(
        400,
        "INVALID_REQUEST",
        'Request body must be a JSON object containing a "request" string.'
      );
    }

    const parsed = analyzeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        firstIssue?.message || "Invalid analysis request.",
        parsed.error.issues.map((issue) => ({
          field: issue.path.join(".") || "body",
          message: issue.message,
        }))
      );
    }

    const analysis = await analyzeProjectRequest(parsed.data.request);
    return res.status(200).json(analysis);
  } catch (error) {
    return next(error);
  }
}
