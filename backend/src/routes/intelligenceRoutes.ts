import { Router } from 'express';
import {
  askCricketAnalyst,
  buildFantasyTeams,
  compareFantasyTeam,
  getFantasyPool,
  getMatchMomentum,
  getPlayerDna,
  getPredictorStatus,
  predictMatchOutcome,
  runWhatIfSimulation,
  trainPredictorModel,
} from '../controllers/intelligenceController';
import { protect } from '../middlewares/authMiddleware';
import { validateFields } from '../middlewares/validationMiddleware';
import {
  analystAskValidator,
  fantasyBuildValidator,
  fantasyCompareValidator,
  matchPredictValidator,
  simulatorRunValidator,
} from '../validators/schemas';

const router = Router();

// Feature 1: AI Cricket Analyst
router.post('/analyst/ask', protect, analystAskValidator, validateFields, askCricketAnalyst);

// Feature 2: Player DNA Analysis
router.get('/player-dna/:id', protect, getPlayerDna);

// Feature 3: Match Momentum Analyzer
router.get('/match-momentum/:matchId', protect, getMatchMomentum);

// Feature 4: AI Match Prediction Engine (scikit-learn)
router.get('/predictor/status', protect, getPredictorStatus);
router.post('/predictor/train', protect, trainPredictorModel);
router.post('/predictor/predict', protect, matchPredictValidator, validateFields, predictMatchOutcome);

// Feature 5: AI Fantasy Team Builder
router.get('/fantasy/pool', protect, getFantasyPool);
router.post('/fantasy/build', protect, fantasyBuildValidator, validateFields, buildFantasyTeams);
router.post('/fantasy/compare', protect, fantasyCompareValidator, validateFields, compareFantasyTeam);

// Feature 6: What-If Match Simulator
router.post('/simulator/run', protect, simulatorRunValidator, validateFields, runWhatIfSimulation);

export default router;
