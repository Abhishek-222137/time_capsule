import express from "express"
import { executeArchiving, getArchivalCandidates } from "../controllers/archival.controller.js";
import { deleteSession } from "../controllers/delete.controller.js";

const router=express.Router();

router.get('/candidates/:sessionId',getArchivalCandidates)
router.post('/move',executeArchiving)
router.delete('/session/:sessionId', deleteSession)


export default router;

