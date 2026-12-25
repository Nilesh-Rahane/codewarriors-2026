import { AppError } from "../utils/AppError.js";
import { estimateRequestSchema } from "../validators/estimateSchema.js";
import { generateProjectEstimate } from "../services/projectEstimationService.js";

export async function estimateProject(req, res, next) {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      throw new AppError(
        400,
        "INVALID_REQUEST",
        "Request body must be a JSON object containing the reviewed project state."
      );
    }

    const parsed = estimateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        firstIssue?.message || "Invalid estimation request.",
        parsed.error.issues.map((issue) => ({
          field: issue.path.join(".") || "body",
          message: issue.message,
        }))
      );
    }

    const estimate = await generateProjectEstimate(parsed.data);
    return res.status(200).json(estimate);
  } catch (error) {
    return next(error);
  }
}
