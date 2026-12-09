import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { Types } from 'mongoose';
import { Match } from '../../models/Match';
import { Team } from '../../models/Team';
import { Player } from '../../models/Player';
import { CareerStats } from '../../models/CareerStats';
import { PlayerMatchStats } from '../../models/PlayerMatchStats';
import { PointsTable } from '../../models/PointsTable';
import { Venue } from '../../models/Venue';
import { cacheManager } from '../../utils/cacheManager';
import {
  buildOwnerFilter,
  getTeamDisplayName,
  resolveMatchWinnerSide,
  safeDiv,
} from './cricketUtils';
import { RatingService } from '../RatingService';

const execFileAsync = promisify(execFile);

export interface MatchPredictRequest {
  teamAId: string;
  teamBId: string;
  venueId?: string;
  format?: string;
  overs?: number;
  tossWinnerId?: string;
  tossDecision?: 'bat' | 'bowl';
  pitchType?: 'batting' | 'balanced' | 'bowling_pace' | 'bowling_spin' | 'unknown';
  userId?: Types.ObjectId | string;
}

export class PredictionService {
  private mlDir = path.resolve(__dirname, '../../../ml');
  private minTrainingMatches = 15;

  private resolvePythonBin(): string {
    if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
    const winVenv = path.join(this.mlDir, '.venv', 'Scripts', 'python.exe');
    if (fs.existsSync(winVenv)) return winVenv;
    const unixVenv = path.join(this.mlDir, '.venv', 'bin', 'python');
    if (fs.existsSync(unixVenv)) return unixVenv;
    return process.platform === 'win32' ? 'python' : 'python3';
  }

  private async runPythonScript(scriptName: string, inputPayload: any): Promise<any> {
    const pyBin = this.resolvePythonBin();
    const scriptPath = path.join(this.mlDir, scriptName);
    const tmpFile = path.join(this.mlDir, `tmp_${Date.now()}_${Math.random().toString(36).slice(2)}.json`);
    fs.writeFileSync(tmpFile, JSON.stringify(inputPayload), 'utf-8');
    try {
      const { stdout } = await execFileAsync(pyBin, [scriptPath, '--input', tmpFile], {
        timeout: 20000,
        maxBuffer: 10 * 1024 * 1024,
      });
      return JSON.parse(stdout.trim());
    } finally {
      if (fs.existsSync(tmpFile)) {
        fs.unlinkSync(tmpFile);
      }
    }
  }

  public async getModelStatus(userId?: Types.ObjectId | string) {
    const cacheKey = `predictor_eval_${userId || 'anon'}`;
    const cached = cacheManager.get<any>(cacheKey);
    if (cached) return cached;

    const metaPath = path.join(this.mlDir, 'artifacts', 'model_metadata.json');
    const ownerFilter = buildOwnerFilter(userId);
    const matchCount = await Match.countDocuments(ownerFilter);

    let metadata: any = null;
    if (fs.existsSync(metaPath)) {
      metadata = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
    }

    const result = {
      minRequiredSamples: this.minTrainingMatches,
      availableHistoricalMatches: matchCount,
      modelMetadata: metadata,
      pythonAvailable: fs.existsSync(this.resolvePythonBin()) || this.resolvePythonBin() !== '',
    };
    cacheManager.set(cacheKey, result, 5 * 60 * 1000);
    return result;
  }

  public async trainFromHistory(userId?: Types.ObjectId | string) {
    const { records } = await this.buildHistoricalFeatureRows(userId);
    try {
      const metadata = await this.runPythonScript('train_predictor.py', {
        records,
        minSamples: this.minTrainingMatches,
      });
      cacheManager.invalidatePrefix('predictor_eval_');
      return metadata;
    } catch (err: any) {
      return {
        trained: false,
        sufficientData: false,
        sampleCount: records.length,
        minRequiredSamples: this.minTrainingMatches,
        reason: `Python scikit-learn runtime unavailable (${err.message}).`,
      };
    }
  }

  public async predictMatch(req: MatchPredictRequest) {
    if (!Types.ObjectId.isValid(req.teamAId) || !Types.ObjectId.isValid(req.teamBId)) {
      throw new Error('Valid teamAId and teamBId are required.');
    }
    if (req.teamAId === req.teamBId) {
      throw new Error('Please choose two distinct teams for match prediction.');
    }

    const [teamA, teamB, venue] = await Promise.all([
      Team.findById(req.teamAId).lean(),
      Team.findById(req.teamBId).lean(),
      req.venueId && Types.ObjectId.isValid(req.venueId) ? Venue.findById(req.venueId).lean() : Promise.resolve(null),
    ]);

    if (!teamA || !teamB) {
      throw new Error('Selected team could not be found.');
    }

    // Ensure model is evaluated against current MongoDB history if artifact missing or stale
    const metaPath = path.join(this.mlDir, 'artifacts', 'model_metadata.json');
    let metadata: any = fs.existsSync(metaPath)
      ? JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
      : null;

    const ownerFilter = buildOwnerFilter(req.userId);
    const allMatches = await Match.find(ownerFilter)
      .populate('teamA', 'name displayName shortName abbreviation')
      .populate('teamB', 'name displayName shortName abbreviation')
      .sort({ date: 1, _id: 1 })
      .lean();

    if (!metadata || metadata.sampleCount !== allMatches.length) {
      metadata = await this.trainFromHistory(req.userId);
    }

    const matchFeatures = await this.computePairwiseFeatures(req, teamA, teamB, allMatches);
    const keyPlayers = await this.getKeyPlayersForTeams(req.teamAId, req.teamBId);

    // If insufficient historical matches for reliable scikit-learn model, return honest limitation
    if (!metadata?.sufficientData) {
      return {
        isPrediction: true,
        sufficientData: false,
        disclaimer: 'Pre-match AI projection — NOT an actual match result.',
        limitationReason:
          metadata?.reason ||
          `Only ${allMatches.length} historical matches found in MongoDB. At least ${this.minTrainingMatches} decisive completed matches are required to train a calibrated scikit-learn model without misleading predictions.`,
        availableMatches: allMatches.length,
        minRequiredMatches: this.minTrainingMatches,
        teamA: { _id: teamA._id.toString(), name: getTeamDisplayName(teamA) },
        teamB: { _id: teamB._id.toString(), name: getTeamDisplayName(teamB) },
        venue: venue ? { _id: venue._id.toString(), name: venue.name } : null,
        observedHeadToHead: matchFeatures.contextSummary.h2h,
        teamAForm: matchFeatures.contextSummary.teamAForm,
        teamBForm: matchFeatures.contextSummary.teamBForm,
        keyPlayers,
        modelEvaluation: metadata,
      };
    }

    let mlOutput: any;
    try {
      mlOutput = await this.runPythonScript('predict_match.py', {
        features: matchFeatures.vector,
        featureCompleteness: matchFeatures.completeness,
      });
    } catch (err: any) {
      return {
        isPrediction: true,
        sufficientData: false,
        disclaimer: 'Pre-match AI projection — NOT an actual match result.',
        limitationReason: `Python scikit-learn inference failed (${err.message}).`,
        teamA: { _id: teamA._id.toString(), name: getTeamDisplayName(teamA) },
        teamB: { _id: teamB._id.toString(), name: getTeamDisplayName(teamB) },
        keyPlayers,
        modelEvaluation: metadata,
      };
    }

    const ptFactor =
      matchFeatures.contextSummary.teamAStanding || matchFeatures.contextSummary.teamBStanding
        ? [
            {
              factorKey: 'points_table_standing',
              factorLabel: 'Tournament Points Table Form',
              rawDiff: Number(
                (
                  (matchFeatures.contextSummary.teamAStanding?.points || 0) -
                  (matchFeatures.contextSummary.teamBStanding?.points || 0)
                ).toFixed(1)
              ),
              impactScore: Number((matchFeatures.vector.winRateDiff * 0.5).toFixed(3)),
              favors:
                matchFeatures.vector.winRateDiff > 0.03
                  ? 'Team A'
                  : matchFeatures.vector.winRateDiff < -0.03
                    ? 'Team B'
                    : 'Neutral',
            },
          ]
        : [];

    return {
      isPrediction: true,
      sufficientData: Boolean(mlOutput.sufficientData),
      disclaimer: 'Pre-match ML prediction computed by scikit-learn — NOT an actual match outcome.',
      teamA: {
        _id: teamA._id.toString(),
        name: getTeamDisplayName(teamA),
        winProbability: mlOutput.teamAWinProbability,
        recentWinRate: matchFeatures.contextSummary.teamAForm.winRate,
        avgScore: matchFeatures.contextSummary.teamAForm.avgRunsFor,
        tournamentStanding: matchFeatures.contextSummary.teamAStanding || null,
      },
      teamB: {
        _id: teamB._id.toString(),
        name: getTeamDisplayName(teamB),
        winProbability: mlOutput.teamBWinProbability,
        recentWinRate: matchFeatures.contextSummary.teamBForm.winRate,
        avgScore: matchFeatures.contextSummary.teamBForm.avgRunsFor,
        tournamentStanding: matchFeatures.contextSummary.teamBStanding || null,
      },
      venue: venue ? { _id: venue._id.toString(), name: venue.name } : null,
      expectedScoreRange: mlOutput.expectedScoreRange,
      confidence: mlOutput.confidence,
      importantFactors: [...(mlOutput.importantFactors || []), ...ptFactor],
      observedHeadToHead: matchFeatures.contextSummary.h2h,
      keyPlayers,
      modelEvaluation: mlOutput.modelEvaluation || metadata,
    };
  }

  private async buildHistoricalFeatureRows(userId?: Types.ObjectId | string) {
    const ownerFilter = buildOwnerFilter(userId);
    const matches = await Match.find(ownerFilter)
      .populate('teamA', 'name displayName shortName abbreviation')
      .populate('teamB', 'name displayName shortName abbreviation')
      .sort({ date: 1, _id: 1 })
      .lean();

    const teamStrengths = await this.computeTeamSquadStrengthMap();

    // Rolling causal history accumulators (updated AFTER each match is added as a training row)
    const teamHistory = new Map<string, Array<{ won: number; runsFor: number; runsAgainst: number }>>();
    const h2hHistory = new Map<string, { aWins: number; total: number }>();
    const venueHistory = new Map<string, { firstRunsSum: number; chaseWins: number; total: number }>();

    const records: any[] = [];

    for (const m of matches as any[]) {
      const winnerSide = resolveMatchWinnerSide(m);
      if (winnerSide !== 'teamA' && winnerSide !== 'teamB') continue;

      const tAId = m.teamA?._id?.toString();
      const tBId = m.teamB?._id?.toString();
      if (!tAId || !tBId) continue;

      const histA = (teamHistory.get(tAId) || []).slice(-10);
      const histB = (teamHistory.get(tBId) || []).slice(-10);

      const statsOf = (arr: Array<{ won: number; runsFor: number; runsAgainst: number }>) => {
        if (arr.length === 0) return { winRate: 0.5, avgFor: 160, avgAgainst: 160 };
        return {
          winRate: arr.reduce((s, x) => s + x.won, 0) / arr.length,
          avgFor: arr.reduce((s, x) => s + x.runsFor, 0) / arr.length,
          avgAgainst: arr.reduce((s, x) => s + x.runsAgainst, 0) / arr.length,
        };
      };

      const sA = statsOf(histA);
      const sB = statsOf(histB);

      const pairKey = [tAId, tBId].sort().join('_');
      const h2h = h2hHistory.get(pairKey);
      const h2hWinRate = h2h && h2h.total > 0
        ? (tAId < tBId ? h2h.aWins : h2h.total - h2h.aWins) / h2h.total
        : 0.5;

      const vId = m.venueId?.toString() || 'unknown';
      const vHist = venueHistory.get(vId);
      const venueChaseBias = vHist && vHist.total > 0 ? vHist.chaseWins / vHist.total - 0.5 : 0;
      const venueAvgFirst = vHist && vHist.total > 0 ? vHist.firstRunsSum / vHist.total : (Number(m.overs) || 20) * 8;

      const strA = teamStrengths.get(tAId) || { bat: 50, bowl: 50 };
      const strB = teamStrengths.get(tBId) || { bat: 50, bowl: 50 };

      let tossAdvantage = 0;
      if (m.toss?.winner) {
        const tw = String(m.toss.winner).toLowerCase();
        if (m.teamA?.name && tw.includes(m.teamA.name.toLowerCase())) tossAdvantage = 1;
        else if (m.teamB?.name && tw.includes(m.teamB.name.toLowerCase())) tossAdvantage = -1;
      }

      const pitchBias = m.pitchType === 'batting' ? 1 : m.pitchType === 'bowling_pace' || m.pitchType === 'bowling_spin' ? -1 : 0;
      const rA = Number(m.teamAScore?.runs) || 0;
      const rB = Number(m.teamBScore?.runs) || 0;

      // Only add row once at least one team has prior match history, or always if dataset is growing
      records.push({
        winRateDiff: sA.winRate - sB.winRate,
        avgRunsForDiff: sA.avgFor - sB.avgFor,
        avgRunsAgainstDiff: sB.avgAgainst - sA.avgAgainst,
        xiBattingDiff: strA.bat - strB.bat,
        xiBowlingDiff: strA.bowl - strB.bowl,
        h2hWinRateDiff: h2hWinRate - 0.5,
        venueChaseBias,
        venueAvgFirstInnings: venueAvgFirst,
        tossAdvantage,
        pitchBattingBias: pitchBias,
        formatOvers: Number(m.overs) || 20,
        teamAWon: winnerSide === 'teamA' ? 1 : 0,
        firstInningsRuns: rA,
      });

      // Update causal accumulators
      const aWonInt = winnerSide === 'teamA' ? 1 : 0;
      teamHistory.set(tAId, [...(teamHistory.get(tAId) || []), { won: aWonInt, runsFor: rA, runsAgainst: rB }]);
      teamHistory.set(tBId, [...(teamHistory.get(tBId) || []), { won: 1 - aWonInt, runsFor: rB, runsAgainst: rA }]);

      const curH2h = h2hHistory.get(pairKey) || { aWins: 0, total: 0 };
      h2hHistory.set(pairKey, {
        aWins: curH2h.aWins + (tAId < tBId ? aWonInt : 1 - aWonInt),
        total: curH2h.total + 1,
      });

      if (vId !== 'unknown') {
        const curV = venueHistory.get(vId) || { firstRunsSum: 0, chaseWins: 0, total: 0 };
        venueHistory.set(vId, {
          firstRunsSum: curV.firstRunsSum + rA,
          chaseWins: curV.chaseWins + (winnerSide === 'teamB' ? 1 : 0),
          total: curV.total + 1,
        });
      }
    }

    return { records };
  }

  private async computePairwiseFeatures(req: MatchPredictRequest, teamA: any, teamB: any, allMatches: any[]) {
    const tAId = teamA._id.toString();
    const tBId = teamB._id.toString();
    const [teamStrengths, pointsRows] = await Promise.all([
      this.computeTeamSquadStrengthMap(),
      PointsTable.find({ teamId: { $in: [teamA._id, teamB._id] } })
        .sort({ isManualOverride: -1, played: -1, updatedAt: -1 })
        .lean(),
    ]);

    const standingByTeam = new Map<string, any>();
    for (const row of pointsRows as any[]) {
      const k = row.teamId?.toString();
      if (k && !standingByTeam.has(k)) {
        standingByTeam.set(k, row);
      }
    }

    const extractTeamForm = (tid: string) => {
      const tMatches = allMatches.filter(
        (m: any) => m.teamA?._id?.toString() === tid || m.teamB?._id?.toString() === tid
      );
      const recent = tMatches.slice(-10);
      let wins = 0;
      let runsFor = 0;
      let runsAgainst = 0;

      for (const m of recent) {
        const isA = m.teamA?._id?.toString() === tid;
        const winnerSide = resolveMatchWinnerSide(m);
        if ((isA && winnerSide === 'teamA') || (!isA && winnerSide === 'teamB')) wins++;
        runsFor += isA ? Number(m.teamAScore?.runs) || 0 : Number(m.teamBScore?.runs) || 0;
        runsAgainst += isA ? Number(m.teamBScore?.runs) || 0 : Number(m.teamAScore?.runs) || 0;
      }

      const scorecardPlayed = recent.length;
      const totalLoggedForTeam = tMatches.length;
      const scorecardWinRate = scorecardPlayed > 0 ? safeDiv(wins, scorecardPlayed, 3) : 0.5;
      const scorecardAvgFor = scorecardPlayed > 0 ? safeDiv(runsFor, scorecardPlayed, 1) : 160;
      const scorecardAvgAgainst = scorecardPlayed > 0 ? safeDiv(runsAgainst, scorecardPlayed, 1) : 160;

      const pt = standingByTeam.get(tid);
      const ptPlayed = Number(pt?.played) || 0;
      // Only blend PointsTable estimates when the team has fewer real logged scorecards than official tournament matches
      if (pt && ptPlayed > totalLoggedForTeam) {
        const ptWinRate = safeDiv((Number(pt.won) || 0) + 0.5 * (Number(pt.tied) || 0), ptPlayed, 3);
        const matchOvers = Number(req.overs) || (req.format === 'ODI' ? 50 : 20);
        const leaguePar = matchOvers * 8.2;
        const nrrRunMargin = (Number(pt.nrr) || 0) * (matchOvers / 2);
        const ptEstFor = Math.max(80, leaguePar + nrrRunMargin);
        const ptEstAgainst = Math.max(80, leaguePar - nrrRunMargin);
        const scorecardWeight = totalLoggedForTeam > 0 ? Math.min(0.45, totalLoggedForTeam / ptPlayed) : 0;

        return {
          played: ptPlayed,
          wins: Number(pt.won) || 0,
          winRate: ptWinRate,
          avgRunsFor: safeDiv(scorecardAvgFor * scorecardWeight + ptEstFor * (1 - scorecardWeight), 1, 1),
          avgRunsAgainst: safeDiv(scorecardAvgAgainst * scorecardWeight + ptEstAgainst * (1 - scorecardWeight), 1, 1),
          standing: {
            played: ptPlayed,
            won: Number(pt.won) || 0,
            lost: Number(pt.lost) || 0,
            tied: Number(pt.tied) || 0,
            points: Number(pt.points) || 0,
            nrr: Number(pt.nrr) || 0,
          },
        };
      }

      return {
        played: scorecardPlayed,
        wins,
        winRate: scorecardWinRate,
        avgRunsFor: scorecardAvgFor,
        avgRunsAgainst: scorecardAvgAgainst,
        standing: pt
          ? {
              played: ptPlayed,
              won: Number(pt.won) || 0,
              lost: Number(pt.lost) || 0,
              tied: Number(pt.tied) || 0,
              points: Number(pt.points) || 0,
              nrr: Number(pt.nrr) || 0,
            }
          : null,
      };
    };

    const formA = extractTeamForm(tAId);
    const formB = extractTeamForm(tBId);

    const h2hMatches = allMatches.filter((m: any) => {
      const a = m.teamA?._id?.toString();
      const b = m.teamB?._id?.toString();
      return (a === tAId && b === tBId) || (a === tBId && b === tAId);
    });
    let h2hAWins = 0;
    for (const m of h2hMatches) {
      const winnerSide = resolveMatchWinnerSide(m);
      const isTeamAInMatch = m.teamA?._id?.toString() === tAId;
      if ((isTeamAInMatch && winnerSide === 'teamA') || (!isTeamAInMatch && winnerSide === 'teamB')) {
        h2hAWins++;
      }
    }
    const h2hRateA = h2hMatches.length > 0 ? h2hAWins / h2hMatches.length : 0.5;

    const vMatches = req.venueId
      ? allMatches.filter((m: any) => m.venueId?.toString() === req.venueId)
      : [];
    const vChaseWins = vMatches.filter((m: any) => resolveMatchWinnerSide(m) === 'teamB').length;
    const vAvgFirst = vMatches.length > 0
      ? vMatches.reduce((s: number, m: any) => s + (Number(m.teamAScore?.runs) || 0), 0) / vMatches.length
      : (Number(req.overs) || 20) * 8;

    const strA = teamStrengths.get(tAId) || { bat: 50, bowl: 50 };
    const strB = teamStrengths.get(tBId) || { bat: 50, bowl: 50 };

    const tossAdvantage = req.tossWinnerId === tAId ? 1 : req.tossWinnerId === tBId ? -1 : 0;
    const pitchBias = req.pitchType === 'batting' ? 1 : req.pitchType === 'bowling_pace' || req.pitchType === 'bowling_spin' ? -1 : 0;

    let knownSignals = 0;
    if (formA.played > 0) knownSignals++;
    if (formB.played > 0) knownSignals++;
    if (h2hMatches.length > 0) knownSignals++;
    if (vMatches.length > 0) knownSignals++;
    if (req.tossWinnerId) knownSignals++;

    return {
      vector: {
        winRateDiff: formA.winRate - formB.winRate,
        avgRunsForDiff: formA.avgRunsFor - formB.avgRunsFor,
        avgRunsAgainstDiff: formB.avgRunsAgainst - formA.avgRunsAgainst,
        xiBattingDiff: strA.bat - strB.bat,
        xiBowlingDiff: strA.bowl - strB.bowl,
        h2hWinRateDiff: h2hRateA - 0.5,
        venueChaseBias: vMatches.length > 0 ? vChaseWins / vMatches.length - 0.5 : 0,
        venueAvgFirstInnings: vAvgFirst,
        tossAdvantage,
        pitchBattingBias: pitchBias,
        formatOvers: Number(req.overs) || (req.format === 'ODI' ? 50 : 20),
      },
      completeness: knownSignals / 5,
      contextSummary: {
        teamAForm: formA,
        teamBForm: formB,
        teamAStanding: formA.standing,
        teamBStanding: formB.standing,
        h2h: {
          played: h2hMatches.length,
          teamAWins: h2hAWins,
          teamBWins: h2hMatches.length - h2hAWins,
        },
      },
    };
  }

  private async computeTeamSquadStrengthMap() {
    const teams = await Team.find({}).select('_id players').lean();
    const careers = await CareerStats.find({}).lean();
    const careerByPlayer = new Map(careers.map((c: any) => [c.playerId?.toString(), c]));
    const result = new Map<string, { bat: number; bowl: number }>();

    for (const t of teams as any[]) {
      let batSum = 0;
      let bowlSum = 0;
      let count = 0;
      for (const pid of t.players || []) {
        const c = careerByPlayer.get(pid.toString());
        if (!c) continue;
        const runs = Number(c.batting?.runs) || 0;
        const balls = Number(c.batting?.balls) || 0;
        const sr = balls > 0 ? (runs / balls) * 100 : 110;
        const wickets = Number(c.bowling?.wickets) || 0;
        const lb = RatingService.oversToLegalBalls(Number(c.bowling?.overs) || 0);
        const econ = lb > 0 ? ((Number(c.bowling?.runsConceded) || 0) / lb) * 6 : 8.5;

        batSum += Math.min(100, (sr / 150) * 60 + Math.min(40, runs / 25));
        bowlSum += wickets > 0 ? Math.min(100, Math.max(10, (10 - econ) * 12 + wickets * 2)) : 35;
        count++;
      }
      result.set(t._id.toString(), {
        bat: count > 0 ? batSum / count : 50,
        bowl: count > 0 ? bowlSum / count : 50,
      });
    }
    return result;
  }

  private async getKeyPlayersForTeams(teamAId: string, teamBId: string) {
    const buildForTeam = async (tid: string) => {
      const team = await Team.findById(tid).select('name players').lean();
      if (!team) return { teamName: 'Team', topBatters: [], topBowlers: [] };

      const playerIds = team.players && team.players.length > 0 ? team.players : [];
      let statsList: any[] = [];
      if (playerIds.length > 0) {
        statsList = await CareerStats.find({ playerId: { $in: playerIds } }).lean();
      } else {
        const logs = await PlayerMatchStats.find({ teamId: new Types.ObjectId(tid) }).select('playerId').lean();
        const uniquePids = Array.from(new Set(logs.map((l) => l.playerId.toString()))).map((id) => new Types.ObjectId(id));
        statsList = await CareerStats.find({ playerId: { $in: uniquePids } }).lean();
      }

      const pDocs = await Player.find({ _id: { $in: statsList.map((s) => s.playerId) } }).select('name fullName').lean();
      const pMap = new Map(pDocs.map((p) => [p._id.toString(), p.fullName || p.name]));

      const topBatters = [...statsList]
        .sort((a, b) => (b.batting?.runs || 0) - (a.batting?.runs || 0))
        .slice(0, 2)
        .map((c) => {
          const runs = c.batting?.runs || 0;
          const balls = c.batting?.balls || 0;
          return {
            playerId: c.playerId.toString(),
            name: pMap.get(c.playerId.toString()) || c.playerName || 'Batter',
            runs,
            strikeRate: balls > 0 ? safeDiv(runs * 100, balls, 1) : 0,
            projectedRole: 'Key Run Scorer',
          };
        });

      const topBowlers = [...statsList]
        .filter((c) => (c.bowling?.wickets || 0) > 0)
        .sort((a, b) => (b.bowling?.wickets || 0) - (a.bowling?.wickets || 0))
        .slice(0, 2)
        .map((c) => {
          const lb = RatingService.oversToLegalBalls(c.bowling?.overs || 0);
          return {
            playerId: c.playerId.toString(),
            name: pMap.get(c.playerId.toString()) || c.playerName || 'Bowler',
            wickets: c.bowling?.wickets || 0,
            economy: lb > 0 ? safeDiv((c.bowling?.runsConceded || 0) * 6, lb, 2) : 0,
            projectedRole: 'Key Wicket Taker',
          };
        });

      return { teamName: getTeamDisplayName(team), topBatters, topBowlers };
    };

    const [teamAKeys, teamBKeys] = await Promise.all([buildForTeam(teamAId), buildForTeam(teamBId)]);
    return { teamA: teamAKeys, teamB: teamBKeys };
  }
}

export default new PredictionService();
