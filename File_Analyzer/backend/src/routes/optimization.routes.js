import express from "express";
import {
  getQuickOptimizationPreview,
  executeQuickOptimization,
} from "../controllers/quickOptimization.controller.js";

const router = express.Router();

// GET - Fetch preview of what will be deleted
// /api/optimization/preview/:sessionId
router.get("/preview/:sessionId", getQuickOptimizationPreview);

// POST - Execute the actual deletion
// Body: { sessionId, fileIds, mode: "trash" | "permanent" }
router.post("/execute", executeQuickOptimization);

export default router;
