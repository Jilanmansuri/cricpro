import { Request, Response } from 'express';
import { Types } from 'mongoose';
import { TournamentService } from '../services/TournamentService';
import { TournamentRepository } from '../repositories/TournamentRepository';
import { StatsService } from '../services/StatsService';
import { AuthRequest } from '../middlewares/authMiddleware';

const tournamentService = new TournamentService();
const tournamentRepository = new TournamentRepository();
const statsService = new StatsService();

export const createTournament = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const payload = {
      name: req.body.name,
      startDate: req.body.startDate,
      endDate: req.body.endDate,
      organizerId: req.user._id
    };

    const tournament = await tournamentService.createTournament(payload);
    res.status(201).json({
      success: true,
      data: tournament
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getTournaments = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as AuthRequest).user?._id;
    const filter = userId ? { organizer: userId } : {};
    const tournaments = await tournamentRepository.find(filter, { sort: { startDate: -1 } });
    res.json({
      success: true,
      data: tournaments
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getTournamentById = async (req: Request, res: Response): Promise<void> => {
  try {
    const tournament = await tournamentService.getTournamentById(req.params.id);
    if (!tournament) {
      res.status(404).json({ success: false, message: 'Tournament not found' });
      return;
    }
    res.json({ success: true, data: tournament });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getTournamentMatches = async (req: Request, res: Response): Promise<void> => {
  try {
    const matches = await tournamentService.getTournamentMatches(req.params.id);
    res.json({
      success: true,
      data: matches,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getTournamentStandings = async (req: Request, res: Response): Promise<void> => {
  try {
    const standings = await tournamentService.getStandings(req.params.id);
    res.json({
      success: true,
      data: standings
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getTournamentLeaders = async (req: Request, res: Response): Promise<void> => {
  try {
    const leaders = await tournamentService.getLeaders(req.params.id);
    res.json({
      success: true,
      data: leaders
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const recalculateTournamentStandings = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!Types.ObjectId.isValid(req.params.id)) {
      res.status(400).json({ success: false, message: 'Invalid tournament ID' });
      return;
    }
    const tId = new Types.ObjectId(req.params.id);
    await statsService.recalculateTournamentPointsTable(tId);
    const standings = await tournamentService.getStandings(req.params.id);
    res.json({
      success: true,
      message: 'Tournament standings recalculated successfully',
      data: standings,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};
