import express from 'express';
import { getContextualInefficiencies, getContextualNamingAnomalies, getExactDuplicatesByFolder, getNearDuplicatesByFolder } from '../controllers/scanAnalysisModule.js';
import { getExactDuplicatesSession } from '../controllers/sessionExact.controller.js';
import { getNearDuplicatesSession } from '../controllers/sessionNear.controller.js';
import { getNamingAnomaliesSession } from '../controllers/sessionNaming.controller.js';
import { getInefficienciesSession } from '../controllers/sessionInefficiencies.controller.js';

const router = express.Router();

router.get('/analysis/exact',getExactDuplicatesByFolder)
router.get('/analysis/near',getNearDuplicatesByFolder)
router.get('/analysis/anomalies',getContextualNamingAnomalies)
router.get('/analysis/inefficiencies',getContextualInefficiencies)

router.get('/complete/analysis/exact/:sessionId',getExactDuplicatesSession)
router.get('/complete/analysis/near/:sessionId',getNearDuplicatesSession)
router.get('/complete/analysis/anomalies/:sessionId',getNamingAnomaliesSession)
router.get('/complete/analysis/inefficiencies/:sessionId',getInefficienciesSession)



export default router;