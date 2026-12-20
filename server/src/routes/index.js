import { Router } from "express";
import healthRoutes from "./healthRoutes.js";
import analyzeRoutes from "./analyzeRoutes.js";

const apiRouter = Router();

apiRouter.use("/health", healthRoutes);
apiRouter.use("/analyze", analyzeRoutes);

export default apiRouter;
