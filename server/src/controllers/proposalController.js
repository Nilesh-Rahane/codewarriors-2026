import { AppError } from "../utils/AppError.js";
import { proposalRequestSchema } from "../validators/proposalSchema.js";
import { generateProjectProposal } from "../services/proposalGenerationService.js";

export async function createProposal(req, res, next) {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      throw new AppError(
        400,
        "INVALID_REQUEST",
        "Request body must be a JSON object containing the reviewed project state."
      );
    }

    const parsed = proposalRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        firstIssue?.message || "Invalid proposal request.",
        parsed.error.issues.map((issue) => ({
          field: issue.path.join(".") || "body",
          message: issue.message,
        }))
      );
    }

    const proposal = await generateProjectProposal(parsed.data);
    return res.status(200).json(proposal);
  } catch (error) {
    return next(error);
  }
}
