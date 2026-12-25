import { Router } from "express";
import { estimateProject } from "../controllers/estimateController.js";

const router = Router();

router.post("/", estimateProject);

export default router;
