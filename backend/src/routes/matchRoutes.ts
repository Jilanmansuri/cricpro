import { Router } from 'express';
import {
  getMatches,
  getMatchById,
  checkDuplicateMatch,
  uploadScorecard,
  exportScorecard,
  bulkExportMatches,
  deleteMatchById,
  assignMatchTournament,
  updateMatchStage
} from '../controllers/matchController';
import { saveManualMatch } from '../controllers/manualMatchController';
import { protect, optionalProtect } from '../middlewares/authMiddleware';
import { upload } from '../middlewares/uploadMiddleware';
import { saveMatchValidator } from '../validators/schemas';
import { validateFields } from '../middlewares/validationMiddleware';

const router = Router();

router.get('/', protect, getMatches);
router.post('/bulk-export', protect, bulkExportMatches);
router.post('/check-duplicate', protect, checkDuplicateMatch);
router.post('/upload', optionalProtect, upload.array('scorecard', 5), uploadScorecard);
router.post('/save', protect, saveMatchValidator, validateFields, saveManualMatch);
router.get('/:id/export', protect, exportScorecard);
router.patch('/:id/tournament', protect, assignMatchTournament);
router.patch('/:id/stage', protect, updateMatchStage);
router.delete('/:id', protect, deleteMatchById);
router.get('/:id', protect, getMatchById);

export default router;
