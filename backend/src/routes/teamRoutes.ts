import { Router } from 'express';
import {
  createTeam,
  getTeams,
  getTeamById,
  getTeamByTeamId,
  resolveTeam,
  bulkImportTeams,
  getTeamHeadToHead,
  triggerAutoUpdate,
  getAutoUpdateStatus,
  getIplOverview,
  getTeamPlayerStats,
  exportIplReport
} from '../controllers/teamController';
import { protect, optionalProtect } from '../middlewares/authMiddleware';
import { createTeamValidator } from '../validators/schemas';
import { validateFields } from '../middlewares/validationMiddleware';

const router = Router();

router.post('/bulk-import', protect, bulkImportTeams);
router.post('/resolve', protect, resolveTeam);
router.get('/master/:teamId', protect, getTeamByTeamId);

router.get('/ipl/overview', optionalProtect, getIplOverview);
router.get('/ipl/export', optionalProtect, exportIplReport);
router.get('/head-to-head', getTeamHeadToHead);
router.get('/head-to-head/:id', getTeamHeadToHead);

router.post('/sync-stats', protect, triggerAutoUpdate);
router.get('/sync-status', protect, getAutoUpdateStatus);

router.post('/', protect, createTeamValidator, validateFields, createTeam);
router.get('/', optionalProtect, getTeams);
router.get('/:id/player-stats', optionalProtect, getTeamPlayerStats);
router.get('/:id', getTeamById);

export default router;
