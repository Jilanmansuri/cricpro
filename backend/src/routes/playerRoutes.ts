import { Router } from 'express';
import {
  getPlayers,
  getPlayerCareer,
  getPlayerHistory,
  createPlayer,
  updatePlayer,
  deletePlayer,
  getLeaderboard,
  getCricketRecords,
  getPlayerRankings,
  getPlayerNameMappings,
  upsertPlayerNameMapping,
  bulkUpsertPlayerNameMappings,
  deletePlayerNameMapping,
  applyNameMappingsToExistingData,
} from '../controllers/playerController';
import { protect } from '../middlewares/authMiddleware';


const router = Router();

router.get('/', protect, getPlayers);
router.get('/leaderboard', protect, getLeaderboard);
router.get('/records', protect, getCricketRecords);
router.get('/rankings', protect, getPlayerRankings);
router.get('/name-mappings', protect, getPlayerNameMappings);
router.post('/name-mappings', protect, upsertPlayerNameMapping);
router.post('/name-mappings/bulk', protect, bulkUpsertPlayerNameMappings);
router.post('/name-mappings/apply-existing', protect, applyNameMappingsToExistingData);
router.delete('/name-mappings/:id', protect, deletePlayerNameMapping);
router.post('/', protect, createPlayer);
router.get('/:id/career', protect, getPlayerCareer);
router.get('/:id/history', protect, getPlayerHistory);
router.put('/:id', protect, updatePlayer);
router.delete('/:id', protect, deletePlayer);

export default router;
