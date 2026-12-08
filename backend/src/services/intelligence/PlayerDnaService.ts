import { Types } from 'mongoose';
import { Player } from '../../models/Player';
import { CareerStats } from '../../models/CareerStats';
import { PlayerMatchStats } from '../../models/PlayerMatchStats';
import { RatingService } from '../RatingService';
import { cacheManager } from '../../utils/cacheManager';
import {
  buildOwnerFilter,
  inferPlayerRole,
  matchesFormatFilter,
  safeDiv,
} from './cricketUtils';

export interface SplitMetricAvailability {
  available: boolean;
  reason: string;
  powerplay?: { runs?: number; balls?: number; overs?: number; wickets?: number; strikeRate?: number; economy?: number };
  middle?: { runs?: number; balls?: number; overs?: number; wickets?: number; strikeRate?: number; economy?: number };
  death?: { runs?: number; balls?: number; overs?: number; wickets?: number; strikeRate?: number; economy?: number };
}

export interface PlayerDnaResponse {
  player: {
    _id: string;
    name: string;
    fullName?: string;
    country?: string;
    inferredRole: 'WK' | 'BAT' | 'AR' | 'BOWL';
    roleIsInferred: boolean;
  };
  format: string;
  sampleSize: {
    matches: number;
    battingInnings: number;
    bowlingInnings: number;
  };
  battingDna: {
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    highestScore: number;
    notOuts: number;
    average: number;
    strikeRate: number;
    boundaryPercentage: number;
    boundaryBallRate: number;
    dotBallPercentage: { available: boolean; value: number | null; note: string };
    phasePerformance: SplitMetricAvailability;
    paceVsSpin: { available: boolean; note: string };
  };
  bowlingDna: {
    overs: number;
    legalBalls: number;
    wickets: number;
    runsConceded: number;
    maidens: number;
    economyRate: number;
    bowlingAverage: number;
    bowlingStrikeRate: number;
    wicketsPerMatch: number;
    phasePerformance: SplitMetricAvailability;
  };
  radarDimensions: Array<{ label: string; score: number }>;
  consistencyScore: number;
  trends: {
    direction: 'Rising' | 'Steady' | 'Dipping' | 'Insufficient Sample';
    recentAvgRuns: number;
    careerAvgRuns: number;
    recentStrikeRate: number;
    recentEconomy: number;
    points: Array<{ label: string; runs: number; strikeRate: number; wickets: number; economy: number }>;
  };
  profile: {
    playingStyle: string;
    playingStyleIsInferred: boolean;
    strengths: Array<{ text: string; isInferred: boolean }>;
    weaknesses: Array<{ text: string; isInferred: boolean }>;
    recommendations: string[];
  };
  similarPlayers: Array<{
    playerId: string;
    name: string;
    similarityPct: number;
    average: number;
    strikeRate: number;
    wickets: number;
    economy: number;
  }>;
  dataAvailability: string[];
}

export class PlayerDnaService {
  public async analyzePlayerDna(
    rawPlayerId: string,
    format: string = 'ALL',
    userId?: Types.ObjectId | string
  ): Promise<PlayerDnaResponse | null> {
    if (!Types.ObjectId.isValid(rawPlayerId)) {
      throw new Error('Invalid player ID');
    }

    const fmtKey = String(format || 'ALL').toUpperCase();
    const cacheKey = `dna_${rawPlayerId}_${fmtKey}_${userId || 'anon'}`;
    const cached = cacheManager.get<PlayerDnaResponse>(cacheKey);
    if (cached) return cached;

    let playerId = new Types.ObjectId(rawPlayerId);
    let player = await Player.findById(playerId).lean();
    if (!player) {
      const careerDoc = await CareerStats.findById(playerId).lean();
      if (careerDoc?.playerId) {
        playerId = careerDoc.playerId as Types.ObjectId;
        player = await Player.findById(playerId).lean();
      }
    }
    if (!player) return null;

    const matchStats = await PlayerMatchStats.find({ playerId })
      .populate({
        path: 'matchId',
        select: 'date format overs venueId',
      })
      .sort({ createdAt: 1 })
      .lean();

    const filteredStats = matchStats
      .filter((s: any) => s.matchId && matchesFormatFilter(s.matchId, fmtKey))
      .sort((a: any, b: any) => {
        const dA = new Date(a.matchId?.date || a.createdAt || 0).getTime();
        const dB = new Date(b.matchId?.date || b.createdAt || 0).getTime();
        return dA - dB;
      });

    // Aggregate batting & bowling strictly from verified match logs
    let battingInnings = 0;
    let runs = 0;
    let balls = 0;
    let fours = 0;
    let sixes = 0;
    let notOuts = 0;
    let highestScore = 0;
    const batRunSeries: number[] = [];

    let bowlingInnings = 0;
    let legalBalls = 0;
    let runsConceded = 0;
    let wickets = 0;
    let maidens = 0;
    const bowlEconSeries: number[] = [];
    const bowlWktSeries: number[] = [];

    let stumpings = 0;

    for (const s of filteredStats as any[]) {
      stumpings += Number(s.fielding?.stumpings) || 0;

      if (!s.batting?.didNotBat) {
        battingInnings++;
        const r = Number(s.batting?.runs) || 0;
        const b = Number(s.batting?.balls) || 0;
        runs += r;
        balls += b;
        fours += Number(s.batting?.fours) || 0;
        sixes += Number(s.batting?.sixes) || 0;
        if (r > highestScore) highestScore = r;
        if ((s.batting?.outStatus || '').toLowerCase() === 'not_out') {
          notOuts++;
        }
        batRunSeries.push(r);
      }

      if (!s.bowling?.didNotBowl && (Number(s.bowling?.overs) || 0) > 0) {
        bowlingInnings++;
        const lb = RatingService.oversToLegalBalls(Number(s.bowling?.overs) || 0);
        const rc = Number(s.bowling?.runsConceded) || 0;
        const wk = Number(s.bowling?.wickets) || 0;
        legalBalls += lb;
        runsConceded += rc;
        wickets += wk;
        maidens += Number(s.bowling?.maidens) || 0;
        if (lb > 0) {
          bowlEconSeries.push((rc / lb) * 6);
        }
        bowlWktSeries.push(wk);
      }
    }

    const matches = filteredStats.length;
    const dismissals = Math.max(0, battingInnings - notOuts);
    const average = dismissals > 0 ? safeDiv(runs, dismissals, 2) : runs;
    const strikeRate = balls > 0 ? safeDiv(runs * 100, balls, 2) : 0;
    const boundaryRuns = fours * 4 + sixes * 6;
    const boundaryPercentage = runs > 0 ? safeDiv(boundaryRuns * 100, runs, 1) : 0;
    const boundaryBallRate = balls > 0 ? safeDiv((fours + sixes) * 100, balls, 1) : 0;

    const overs = RatingService.legalBallsToOvers(legalBalls);
    const economyRate = legalBalls > 0 ? safeDiv((runsConceded * 6), legalBalls, 2) : 0;
    const bowlingAverage = wickets > 0 ? safeDiv(runsConceded, wickets, 2) : 0;
    const bowlingStrikeRate = wickets > 0 ? safeDiv(legalBalls, wickets, 1) : 0;
    const wicketsPerMatch = matches > 0 ? safeDiv(wickets, matches, 2) : 0;

    const inferredRole = inferPlayerRole({
      explicitRole: (player as any).role,
      runs,
      ballsFaced: balls,
      wickets,
      oversBowled: overs,
      stumpings,
    });

    // Consistency Score (0-100) from variance & threshold hit rates
    const consistencyScore = this.computeConsistencyScore(batRunSeries, bowlWktSeries, bowlEconSeries);

    // Performance Trends (last 5 vs overall)
    const recentSlice = filteredStats.slice(-5);
    let recBatInnings = 0;
    let recRuns = 0;
    let recBalls = 0;
    let recLegalBalls = 0;
    let recRunsConceded = 0;
    for (const r of recentSlice as any[]) {
      if (!r.batting?.didNotBat) {
        recBatInnings++;
        recRuns += Number(r.batting?.runs) || 0;
        recBalls += Number(r.batting?.balls) || 0;
      }
      if (!r.bowling?.didNotBowl && (Number(r.bowling?.overs) || 0) > 0) {
        recLegalBalls += RatingService.oversToLegalBalls(Number(r.bowling?.overs) || 0);
        recRunsConceded += Number(r.bowling?.runsConceded) || 0;
      }
    }

    const recentAvgRuns = recBatInnings > 0 ? safeDiv(recRuns, recBatInnings, 1) : 0;
    const careerAvgRuns = battingInnings > 0 ? safeDiv(runs, battingInnings, 1) : 0;
    const recentStrikeRate = recBalls > 0 ? safeDiv(recRuns * 100, recBalls, 1) : 0;
    const recentEconomy = recLegalBalls > 0 ? safeDiv(recRunsConceded * 6, recLegalBalls, 2) : 0;

    let direction: 'Rising' | 'Steady' | 'Dipping' | 'Insufficient Sample' = 'Insufficient Sample';
    if (matches >= 4) {
      const batDelta = careerAvgRuns > 0 ? (recentAvgRuns - careerAvgRuns) / careerAvgRuns : 0;
      const bowlDelta = economyRate > 0 && recentEconomy > 0 ? (economyRate - recentEconomy) / economyRate : 0;
      const combinedDelta = inferredRole === 'BOWL' ? bowlDelta : batDelta;
      if (combinedDelta >= 0.12) direction = 'Rising';
      else if (combinedDelta <= -0.12) direction = 'Dipping';
      else direction = 'Steady';
    }

    const trendPoints = filteredStats.slice(-12).map((s: any, idx: number) => {
      const d = s.matchId?.date ? new Date(s.matchId.date) : null;
      const label = d && !Number.isNaN(d.getTime())
        ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        : `M${idx + 1}`;
      const r = Number(s.batting?.runs) || 0;
      const b = Number(s.batting?.balls) || 0;
      const lb = RatingService.oversToLegalBalls(Number(s.bowling?.overs) || 0);
      const rc = Number(s.bowling?.runsConceded) || 0;
      return {
        label,
        runs: r,
        strikeRate: b > 0 ? safeDiv(r * 100, b, 1) : 0,
        wickets: Number(s.bowling?.wickets) || 0,
        economy: lb > 0 ? safeDiv(rc * 6, lb, 2) : 0,
      };
    });

    // Radar DNA scores (0-100 normalized cleanly via RatingService benchmarks)
    const radarDimensions = [
      { label: 'Bat Avg', score: battingInnings > 0 ? RatingService.normalizeLinear(average, 10, 55) : 0 },
      { label: 'Strike Rate', score: balls > 0 ? RatingService.normalizeLinear(strikeRate, 90, 175) : 0 },
      { label: 'Boundary %', score: runs > 0 ? RatingService.normalizeLinear(boundaryPercentage, 20, 75) : 0 },
      { label: 'Consistency', score: consistencyScore },
      {
        label: 'Bowl Control',
        score: legalBalls > 0 ? RatingService.normalizeInverted(economyRate, 4.5, 11.5) : 0,
      },
      {
        label: 'Wicket Threat',
        score: bowlingInnings > 0 ? RatingService.normalizeLinear(wicketsPerMatch, 0.2, 2.5) : 0,
      },
    ];

    const profile = this.buildProfileClassification({
      matches,
      battingInnings,
      bowlingInnings,
      runs,
      average,
      strikeRate,
      boundaryPercentage,
      economyRate,
      wickets,
      wicketsPerMatch,
      inferredRole,
    });

    const similarPlayers = await this.findSimilarPlayers({
      targetId: playerId,
      targetVec: [average, strikeRate, boundaryPercentage, economyRate, wicketsPerMatch],
      userId,
    });

    const dataAvailability: string[] = [
      'Ball-by-ball dot-ball percentage is unavailable in current match scorecard records.',
      'Over-phase splits (Powerplay / Middle / Death) are unavailable unless match overs telemetry is uploaded.',
      'Pace vs Spin split performance requires delivery-level bowler classification not present in standard scorecards.',
    ];

    const response: PlayerDnaResponse = {
      player: {
        _id: playerId.toString(),
        name: player.name,
        fullName: player.fullName || player.name,
        country: player.country || '',
        inferredRole,
        roleIsInferred: !(player as any).role,
      },
      format: fmtKey,
      sampleSize: { matches, battingInnings, bowlingInnings },
      battingDna: {
        runs,
        balls,
        fours,
        sixes,
        highestScore,
        notOuts,
        average,
        strikeRate,
        boundaryPercentage,
        boundaryBallRate,
        dotBallPercentage: {
          available: false,
          value: null,
          note: 'Requires ball-by-ball data; only boundary vs non-boundary scoring can be observed.',
        },
        phasePerformance: {
          available: false,
          reason: 'No phase-level (Overs 1-6 / 7-15 / 16-20) ball logs recorded for player innings.',
        },
        paceVsSpin: {
          available: false,
          note: 'Requires bowler-type delivery tagging across innings.',
        },
      },
      bowlingDna: {
        overs,
        legalBalls,
        wickets,
        runsConceded,
        maidens,
        economyRate,
        bowlingAverage,
        bowlingStrikeRate,
        wicketsPerMatch,
        phasePerformance: {
          available: false,
          reason: 'No phase-level overs splits recorded for bowling spells.',
        },
      },
      radarDimensions,
      consistencyScore,
      trends: {
        direction,
        recentAvgRuns,
        careerAvgRuns,
        recentStrikeRate,
        recentEconomy,
        points: trendPoints,
      },
      profile,
      similarPlayers,
      dataAvailability,
    };

    cacheManager.set(cacheKey, response, 5 * 60 * 1000);
    return response;
  }

  private computeConsistencyScore(batRuns: number[], bowlWkts: number[], bowlEcons: number[]): number {
    if (batRuns.length === 0 && bowlEcons.length === 0) return 0;

    let batScore = 0;
    if (batRuns.length > 0) {
      const thresholdHits = batRuns.filter((r) => r >= 25).length / batRuns.length;
      const mean = batRuns.reduce((a, b) => a + b, 0) / batRuns.length;
      const variance = batRuns.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / batRuns.length;
      const cv = mean > 0 ? Math.sqrt(variance) / mean : 1.5;
      const stability = Math.max(0, 1 - Math.min(cv, 1.5) / 1.5);
      batScore = (thresholdHits * 0.6 + stability * 0.4) * 100;
    }

    let bowlScore = 0;
    if (bowlEcons.length > 0) {
      const wicketConsistency = bowlWkts.filter((w) => w >= 1).length / bowlWkts.length;
      const controlConsistency = bowlEcons.filter((e) => e <= 8.0).length / bowlEcons.length;
      bowlScore = (wicketConsistency * 0.5 + controlConsistency * 0.5) * 100;
    }

    if (batRuns.length > 0 && bowlEcons.length > 0) {
      return Math.round(batScore * 0.55 + bowlScore * 0.45);
    }
    return Math.round(batRuns.length > 0 ? batScore : bowlScore);
  }

  private buildProfileClassification(stats: {
    matches: number;
    battingInnings: number;
    bowlingInnings: number;
    runs: number;
    average: number;
    strikeRate: number;
    boundaryPercentage: number;
    economyRate: number;
    wickets: number;
    wicketsPerMatch: number;
    inferredRole: string;
  }) {
    const strengths: Array<{ text: string; isInferred: boolean }> = [];
    const weaknesses: Array<{ text: string; isInferred: boolean }> = [];
    const recommendations: string[] = [];

    if (stats.matches === 0) {
      return {
        playingStyle: 'No match records in selected format filter',
        playingStyleIsInferred: false,
        strengths: [{ text: 'Insufficient match history in selected format.', isInferred: false }],
        weaknesses: [],
        recommendations: ['Upload or record matches in this format to unlock full Player DNA profiling.'],
      };
    }

    let style = 'Utility Squad Contributor';
    if (stats.inferredRole === 'AR' && stats.average >= 25 && stats.wicketsPerMatch >= 0.8) {
      style = 'High-Impact Two-Way All-Rounder (Inferred from batting & bowling contribution)';
    } else if (stats.strikeRate >= 145 && stats.boundaryPercentage >= 55) {
      style = 'Aggressive Boundary Striker (Inferred from high strike rate & boundary ratio)';
    } else if (stats.average >= 38 && stats.strikeRate < 130) {
      style = 'Innings Anchor / Accumulator (Inferred from high average & controlled tempo)';
    } else if (stats.economyRate > 0 && stats.economyRate <= 6.8 && stats.wicketsPerMatch >= 1.0) {
      style = 'Tight Strike Bowler (Inferred from low economy & steady wicket-taking)';
    } else if (stats.wicketsPerMatch >= 1.3) {
      style = 'Wicket-Taking Attack Bowler (Inferred from high wickets per match)';
    }

    if (stats.battingInnings >= 2 && stats.average >= 35) {
      strengths.push({ text: `High batting average (${stats.average}) across ${stats.battingInnings} innings.`, isInferred: false });
    }
    if (stats.battingInnings >= 2 && stats.strikeRate >= 140) {
      strengths.push({ text: `Explosive scoring tempo (${stats.strikeRate} SR, ${stats.boundaryPercentage}% runs in boundaries).`, isInferred: false });
    }
    if (stats.bowlingInnings >= 2 && stats.economyRate > 0 && stats.economyRate <= 7.2) {
      strengths.push({ text: `Disciplined containment with ${stats.economyRate} economy across ${stats.bowlingInnings} spells.`, isInferred: false });
    }
    if (stats.bowlingInnings >= 2 && stats.wicketsPerMatch >= 1.2) {
      strengths.push({ text: `Consistent breakthrough rate (${stats.wicketsPerMatch} wickets/match, ${stats.wickets} total).`, isInferred: false });
    }

    if (stats.battingInnings >= 3 && stats.average < 18) {
      weaknesses.push({ text: `Batting average sits at ${stats.average} over ${stats.battingInnings} innings — early dismissals risk.`, isInferred: true });
      recommendations.push('Focus on settling in the first 10 deliveries before expanding shot selection.');
    }
    if (stats.battingInnings >= 3 && stats.strikeRate < 110 && stats.runs >= 30) {
      weaknesses.push({ text: `Strike rate (${stats.strikeRate}) trails typical modern white-ball benchmarks.`, isInferred: false });
      recommendations.push('Increase boundary conversion percentage or single rotation between overs.');
    }
    if (stats.bowlingInnings >= 3 && stats.economyRate > 9.0) {
      weaknesses.push({ text: `High bowling economy (${stats.economyRate} RPO) concedes pressure.`, isInferred: false });
      recommendations.push('Mix pace variations and defensive lines on flat surfaces.');
    }

    if (strengths.length === 0) {
      strengths.push({
        text: `Sample size (${stats.matches} matches): steady baseline metrics recorded (${stats.runs} runs, ${stats.wickets} wickets).`,
        isInferred: false,
      });
    }
    if (recommendations.length === 0) {
      recommendations.push('Continue logging match scorecards to unlock deeper phase & trend telemetry.');
    }

    return {
      playingStyle: style,
      playingStyleIsInferred: true,
      strengths,
      weaknesses,
      recommendations,
    };
  }

  private async findSimilarPlayers(params: {
    targetId: Types.ObjectId;
    targetVec: number[];
    userId?: Types.ObjectId | string;
  }) {
    const { targetId, targetVec } = params;
    const ownerFilter = buildOwnerFilter(params.userId);
    const players = await Player.find(ownerFilter).select('_id name').limit(150).lean();
    const playerIds = players.map((p) => p._id);
    const careers = await CareerStats.find({ playerId: { $in: playerIds } }).lean();

    const scales = [40, 130, 50, 8, 1.5];
    const normalize = (v: number[]) => v.map((x, idx) => x / (scales[idx] || 1));
    const normTarget = normalize(targetVec);

    const results: Array<{
      playerId: string;
      name: string;
      similarityPct: number;
      average: number;
      strikeRate: number;
      wickets: number;
      economy: number;
    }> = [];

    const playerNameMap = new Map(players.map((p) => [p._id.toString(), p.name]));

    for (const c of careers as any[]) {
      if (!c.playerId || c.playerId.toString() === targetId.toString()) continue;
      const matches = c.batting?.matches || 0;
      if (matches < 2) continue;

      const runs = c.batting?.runs || 0;
      const balls = c.batting?.balls || 0;
      const inn = c.batting?.innings || matches;
      const dismissals = Math.max(0, inn - (c.batting?.notOuts || 0));
      const avg = dismissals > 0 ? runs / dismissals : runs;
      const sr = balls > 0 ? (runs / balls) * 100 : 0;
      const bPct = runs > 0 ? (((c.batting?.fours || 0) * 4 + (c.batting?.sixes || 0) * 6) / runs) * 100 : 0;

      const lb = RatingService.oversToLegalBalls(c.bowling?.overs || 0);
      const econ = lb > 0 ? ((c.bowling?.runsConceded || 0) / lb) * 6 : 0;
      const wkPerMatch = matches > 0 ? (c.bowling?.wickets || 0) / matches : 0;

      const vec = normalize([avg, sr, bPct, econ, wkPerMatch]);
      const dot = normTarget.reduce((sum, val, i) => sum + val * vec[i], 0);
      const magA = Math.sqrt(normTarget.reduce((s, v) => s + v * v, 0));
      const magB = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
      const sim = magA > 0 && magB > 0 ? Math.max(0, Math.min(1, dot / (magA * magB))) : 0;

      results.push({
        playerId: c.playerId.toString(),
        name: playerNameMap.get(c.playerId.toString()) || c.playerName || 'Player',
        similarityPct: Math.round(sim * 100),
        average: parseFloat(avg.toFixed(1)),
        strikeRate: parseFloat(sr.toFixed(1)),
        wickets: c.bowling?.wickets || 0,
        economy: parseFloat(econ.toFixed(2)),
      });
    }

    return results.sort((a, b) => b.similarityPct - a.similarityPct).slice(0, 4);
  }
}

export default new PlayerDnaService();
