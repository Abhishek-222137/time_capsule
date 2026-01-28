import express from 'express';
import { triggerScan } from '../controllers/scan.controller.js';
import { getExactDuplicates, getInefficiencies, getNamingAnomalies, getNearDuplicates } from '../controllers/scanGetter.js';
import { getScanAnalytics, getSessionDetails } from '../controllers/sessionGetter.js';
import { buildTree, getTreeSync } from '../services/treeBuilder.js';

const router = express.Router();

router.post('/start', triggerScan);

router.get('/exact/:sessionId',getExactDuplicates)
router.get('/near/:sessionId', getNearDuplicates);
router.get('/anomalies/:sessionId', getNamingAnomalies);
router.get('/inefficiencies/:sessionId', getInefficiencies);
router.get('/analytics/:sessionId',getScanAnalytics)


router.get('/tree/sync/:sessionId',getTreeSync);
router.get('/tree/:sessionId',buildTree)

router.get("/session/:sessionId",getSessionDetails)

export default router;