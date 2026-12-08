import { Response } from 'express';
import { AuthRequest } from '../middlewares/authMiddleware';
import aiAnalystService from '../services/intelligence/AiAnalystService';
import playerDnaService from '../services/intelligence/PlayerDnaService';
import momentumService from '../services/intelligence/MomentumService';
import predictionService from '../services/intelligence/PredictionService';
import fantasyBuilderService from '../services/intelligence/FantasyBuilderService';
import simulatorService from '../services/intelligence/SimulatorService';

export const askCricketAnalyst = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { question, history, context } = req.body;
    const data = await aiAnalystService.answerQuestion({
      question,
      history,
      context,
      userId: req.user?._id,
    });
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message || 'AI Analyst query failed' });
  }
};

export const getPlayerDna = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const format = (req.query.format as string) || 'ALL';
    const data = await playerDnaService.analyzePlayerDna(req.params.id, format, req.user?._id);
    if (!data) {
      res.status(404).json({ success: false, message: 'Player not found' });
      return;
    }
    res.json({ success: true, data });
  } catch (error: any) {
    const status = error.message?.includes('Invalid') ? 400 : 500;
    res.status(status).json({ success: false, message: error.message });
  }
};

export const getMatchMomentum = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const data = await momentumService.analyzeMatchMomentum(req.params.matchId);
    if (!data) {
      res.status(404).json({ success: false, message: 'Match not found' });
      return;
    }
    res.json({ success: true, data });
  } catch (error: any) {
    const status = error.message?.includes('Invalid') ? 400 : 500;
    res.status(status).json({ success: false, message: error.message });
  }
};

export const getPredictorStatus = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const data = await predictionService.getModelStatus(req.user?._id);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const trainPredictorModel = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const data = await predictionService.trainFromHistory(req.user?._id);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const predictMatchOutcome = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const data = await predictionService.predictMatch({
      ...req.body,
      userId: req.user?._id,
    });
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message || 'Prediction failed' });
  }
};

export const getFantasyPool = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const rawTeams = req.query.teamIds as string | undefined;
    const teamIds = rawTeams ? rawTeams.split(',').map((s) => s.trim()).filter(Boolean) : undefined;
    const data = await fantasyBuilderService.getPlayerPool({
      userId: req.user?._id,
      teamIds,
    });
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const buildFantasyTeams = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const data = await fantasyBuilderService.buildRecommendedCombinations({
      userId: req.user?._id,
      teamIds: req.body.teamIds,
      budget: req.body.budget,
      maxPerTeam: req.body.maxPerTeam,
    });
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const compareFantasyTeam = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const data = await fantasyBuilderService.compareUserTeamWithAi({
      userId: req.user?._id,
      playerIds: req.body.playerIds || [],
      captainId: req.body.captainId,
      viceCaptainId: req.body.viceCaptainId,
      budget: req.body.budget,
    });
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const runWhatIfSimulation = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const data = await simulatorService.runSimulation({
      primary: req.body.primary,
      comparison: req.body.comparison,
    });
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};
