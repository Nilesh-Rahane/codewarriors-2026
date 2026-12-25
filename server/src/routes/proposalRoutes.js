import { Router } from "express";
import { createProposal } from "../controllers/proposalController.js";

const router = Router();

router.post("/", createProposal);

export default router;
