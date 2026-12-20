import { Router } from "express";
import { analyzeRequest } from "../controllers/analyzeController.js";

const router = Router();

router.post("/", analyzeRequest);

export default router;
