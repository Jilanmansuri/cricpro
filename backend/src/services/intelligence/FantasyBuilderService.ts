import { Types } from 'mongoose';
import { Player } from '../../models/Player';
import { CareerStats } from '../../models/CareerStats';
import { PlayerMatchStats } from '../../models/PlayerMatchStats';
import { Team } from '../../models/Team';
import { RatingService } from '../RatingService';
import { cacheManager } from '../../utils/cacheManager';
import { buildOwnerFilter, inferPlayerRole, safeDiv } from './cricketUtils';

export type FantasyRole = 'WK' | 'BAT' | 'AR' | 'BOWL';
export type FantasyStrategy = 'balanced' | 'batting_heavy' | 'bowling_attack';

export interface FantasyPoolPlayer {
  playerId: string;
  name: string;
  teamName: string;
  teamId: string;
  role: FantasyRole;
  credits: number;
  projectedPoints: number;
  recentFormPoints: number;
  stats: {
    matches: number;
    runs: number;
    battingAverage: number;
    strikeRate: number;
    wickets: number;
    economy: number;
    catches: number;
  };
}

export interface FantasyTeamCombination {
  strategy: FantasyStrategy;
  label: string;
  totalCredits: number;
  remainingBudget: number;
  projectedTotalPoints: number;
  captain: { playerId: string; name: string; multiplier: number };
  viceCaptain: { playerId: string; name: string; multiplier: number };
  roleBreakdown: Record<FantasyRole, number>;
  teamBreakdown: Array<{ teamName: string; count: number }>;
  players: FantasyPoolPlayer[];
}

export class FantasyBuilderService {
  public async getPlayerPool(params: {
    userId?: Types.ObjectId | string;
    teamIds?: string[];
  }): Promise<FantasyPoolPlayer[]> {
    const cacheKey = `fantasy_pool_${params.userId || 'anon'}_${(params.teamIds || []).join(',')}`;
    const cached = cacheManager.get<FantasyPoolPlayer[]>(cacheKey);
    if (cached) return cached;

    const ownerFilter = buildOwnerFilter(params.userId);
    const validTeamIds = (params.teamIds || []).filter((id) => Types.ObjectId.isValid(id));

    let teams = await Team.find(
      validTeamIds.length > 0 ? { _id: { $in: validTeamIds } } : ownerFilter
    )
      .select('_id name displayName shortName players')
      .lean();

    const playerTeamMap = new Map<string, { teamId: string; teamName: string }>();
    for (const t of teams as any[]) {
      const tName = t.shortName || t.displayName || t.name || 'Squad';
      for (const pId of t.players || []) {
        playerTeamMap.set(pId.toString(), { teamId: t._id.toString(), teamName: tName });
      }
    }

    const playerQuery: any = validTeamIds.length > 0
      ? { _id: { $in: Array.from(playerTeamMap.keys()).map((id) => new Types.ObjectId(id)) } }
      : ownerFilter;

    const players = await Player.find(playerQuery).limit(200).lean();
    const playerIds = players.map((p) => p._id);

    const careers = await CareerStats.find({ playerId: { $in: playerIds } }).lean();
    const careerMap = new Map(careers.map((c: any) => [c.playerId.toString(), c]));

    // Recent 3-match form per player from verified PlayerMatchStats
    const recentLogs = await PlayerMatchStats.find({ playerId: { $in: playerIds } })
      .populate('teamId', 'name shortName displayName')
      .sort({ createdAt: -1 })
      .limit(playerIds.length * 4)
      .lean();

    const recentByPlayer = new Map<string, any[]>();
    for (const log of recentLogs as any[]) {
      const pid = log.playerId.toString();
      const arr = recentByPlayer.get(pid) || [];
      if (arr.length < 3) {
        arr.push(log);
        recentByPlayer.set(pid, arr);
      }
      if (!playerTeamMap.has(pid) && log.teamId) {
        playerTeamMap.set(pid, {
          teamId: log.teamId._id?.toString() || 'unassigned',
          teamName: log.teamId.shortName || log.teamId.displayName || log.teamId.name || 'Club',
        });
      }
    }

    const pool: FantasyPoolPlayer[] = [];
    for (const p of players as any[]) {
      const pid = p._id.toString();
      const career: any = careerMap.get(pid);
      const matches = Number(career?.batting?.matches) || 0;
      const runs = Number(career?.batting?.runs) || 0;
      const balls = Number(career?.batting?.balls) || 0;
      const inn = Number(career?.batting?.innings) || matches;
      const notOuts = Number(career?.batting?.notOuts) || 0;
      const dismissals = Math.max(0, inn - notOuts);
      const battingAverage = dismissals > 0 ? safeDiv(runs, dismissals, 1) : runs;
      const strikeRate = balls > 0 ? safeDiv(runs * 100, balls, 1) : 0;

      const oversBowled = Number(career?.bowling?.overs) || 0;
      const legalBalls = RatingService.oversToLegalBalls(oversBowled);
      const wickets = Number(career?.bowling?.wickets) || 0;
      const runsConceded = Number(career?.bowling?.runsConceded) || 0;
      const economy = legalBalls > 0 ? safeDiv(runsConceded * 6, legalBalls, 2) : 0;
      const catches = Number(career?.fielding?.catches) || 0;
      const stumpings = Number(career?.fielding?.stumpings) || 0;

      if (matches === 0 && runs === 0 && wickets === 0) continue;

      const role = inferPlayerRole({
        explicitRole: p.role,
        runs,
        ballsFaced: balls,
        wickets,
        oversBowled,
        stumpings,
      });

      const careerPointsPerMatch = this.calculateFantasyMatchPoints({
        runs,
        fours: Number(career?.batting?.fours) || 0,
        sixes: Number(career?.batting?.sixes) || 0,
        wickets,
        maidens: Number(career?.bowling?.maidens) || 0,
        catches,
        stumpings,
        runOuts: Number(career?.fielding?.runOuts) || 0,
        matches: Math.max(1, matches),
      });

      const recList = recentByPlayer.get(pid) || [];
      const recPts = recList.length > 0
        ? recList.reduce((sum, r) => sum + this.calculateSingleMatchPoints(r), 0) / recList.length
        : careerPointsPerMatch;

      const projectedPoints = parseFloat((careerPointsPerMatch * 0.55 + recPts * 0.45).toFixed(1));

      // Deterministic credit rating in [6.5, 10.5] scaled from projected impact
      const rawCredits = 6.5 + Math.min(4.0, (projectedPoints / 75) * 4.0);
      const credits = parseFloat((Math.round(rawCredits * 2) / 2).toFixed(1));

      const teamMeta = playerTeamMap.get(pid) || {
        teamId: p.iplTeamId || p.nationalTeamId || 'squad',
        teamName: p.country || 'Squad',
      };

      pool.push({
        playerId: pid,
        name: p.fullName || p.name,
        teamName: teamMeta.teamName,
        teamId: teamMeta.teamId,
        role,
        credits,
        projectedPoints,
        recentFormPoints: parseFloat(recPts.toFixed(1)),
        stats: {
          matches,
          runs,
          battingAverage,
          strikeRate,
          wickets,
          economy,
          catches,
        },
      });
    }

    pool.sort((a, b) => b.projectedPoints - a.projectedPoints);
    cacheManager.set(cacheKey, pool, 5 * 60 * 1000);
    return pool;
  }

  public async buildRecommendedCombinations(params: {
    userId?: Types.ObjectId | string;
    teamIds?: string[];
    budget?: number;
    maxPerTeam?: number;
  }): Promise<{
    poolSize: number;
    budget: number;
    sufficientPool: boolean;
    disclaimer: string;
    combinations: FantasyTeamCombination[];
  }> {
    const budget = Math.min(120, Math.max(85, Number(params.budget) || 100));
    const maxPerTeam = Math.min(11, Math.max(4, Number(params.maxPerTeam) || 7));
    const pool = await this.getPlayerPool({ userId: params.userId, teamIds: params.teamIds });

    if (pool.length < 11) {
      return {
        poolSize: pool.length,
        budget,
        sufficientPool: false,
        disclaimer: 'Analytical cricket fantasy assistant based on historical match data — no real-money wagering.',
        combinations: [],
      };
    }

    const strategies: Array<{ key: FantasyStrategy; label: string; rules: Record<FantasyRole, [number, number]> }> = [
      {
        key: 'balanced',
        label: 'Balanced AI XI',
        rules: { WK: [1, 4], BAT: [3, 6], AR: [1, 4], BOWL: [3, 6] },
      },
      {
        key: 'batting_heavy',
        label: 'Batting Power XI',
        rules: { WK: [1, 4], BAT: [4, 7], AR: [1, 4], BOWL: [2, 5] },
      },
      {
        key: 'bowling_attack',
        label: 'Bowling Attack XI',
        rules: { WK: [1, 3], BAT: [2, 5], AR: [1, 4], BOWL: [4, 7] },
      },
    ];

    const combinations: FantasyTeamCombination[] = [];
    for (const strat of strategies) {
      const solved = this.solveOptimalXI(pool, budget, maxPerTeam, strat.key, strat.label, strat.rules);
      if (solved) combinations.push(solved);
    }

    return {
      poolSize: pool.length,
      budget,
      sufficientPool: combinations.length > 0,
      disclaimer: 'Analytical cricket fantasy assistant powered by verified performance stats — zero gambling or real-money wagering.',
      combinations,
    };
  }

  public async compareUserTeamWithAi(params: {
    userId?: Types.ObjectId | string;
    playerIds: string[];
    captainId?: string;
    viceCaptainId?: string;
    budget?: number;
  }) {
    const budget = Number(params.budget) || 100;
    const pool = await this.getPlayerPool({ userId: params.userId });
    const poolMap = new Map(pool.map((p) => [p.playerId, p]));

    const userPlayers = params.playerIds
      .map((id) => poolMap.get(id))
      .filter((p): p is FantasyPoolPlayer => Boolean(p));

    const userSummary = this.summarizeCustomXI(userPlayers, params.captainId, params.viceCaptainId, budget);
    const aiBuild = await this.buildRecommendedCombinations({ userId: params.userId, budget });
    const bestAi = aiBuild.combinations[0] || null;

    const pointsDelta = bestAi
      ? parseFloat((userSummary.projectedTotalPoints - bestAi.projectedTotalPoints).toFixed(1))
      : 0;

    return {
      userTeam: userSummary,
      aiRecommended: bestAi,
      pointsDelta,
      verdict: !bestAi
        ? 'Insufficient player pool to benchmark against an optimal XI.'
        : pointsDelta >= 0
          ? 'Your custom XI matches or outperforms the AI baseline projection.'
          : `AI Optimal XI projects ${Math.abs(pointsDelta)} more points within the ${budget}-credit cap.`,
    };
  }

  private solveOptimalXI(
    pool: FantasyPoolPlayer[],
    budget: number,
    maxPerTeam: number,
    strategy: FantasyStrategy,
    label: string,
    roleBounds: Record<FantasyRole, [number, number]>
  ): FantasyTeamCombination | null {
    const scoreFn = (p: FantasyPoolPlayer): number => {
      if (strategy === 'batting_heavy' && (p.role === 'BAT' || p.role === 'WK')) return p.projectedPoints * 1.15;
      if (strategy === 'bowling_attack' && p.role === 'BOWL') return p.projectedPoints * 1.15;
      return p.projectedPoints;
    };

    const sorted = [...pool].sort((a, b) => scoreFn(b) - scoreFn(a));
    const selected: FantasyPoolPlayer[] = [];
    const selectedIds = new Set<string>();
    const roleCounts: Record<FantasyRole, number> = { WK: 0, BAT: 0, AR: 0, BOWL: 0 };
    const teamCounts: Record<string, number> = {};
    let spent = 0;

    const canAdd = (p: FantasyPoolPlayer, reserveSlotsAfter: number, minRequiredReserveCredits = 6.5): boolean => {
      if (selectedIds.has(p.playerId)) return false;
      if (roleCounts[p.role] >= roleBounds[p.role][1]) return false;
      const tCount = teamCounts[p.teamId] || 0;
      if (Object.keys(teamCounts).length >= 2 && tCount >= maxPerTeam) return false;
      if (spent + p.credits + reserveSlotsAfter * minRequiredReserveCredits > budget) return false;
      return true;
    };

    // Pass 1: Satisfy minimum required count for each role
    const rolesOrder: FantasyRole[] = ['WK', 'AR', 'BOWL', 'BAT'];
    for (const role of rolesOrder) {
      const minNeed = roleBounds[role][0];
      const candidates = sorted.filter((p) => p.role === role);
      for (const p of candidates) {
        if (roleCounts[role] >= minNeed) break;
        const slotsLeft = 11 - selected.length - 1;
        if (canAdd(p, slotsLeft, 6.5)) {
          selected.push(p);
          selectedIds.add(p.playerId);
          roleCounts[role]++;
          teamCounts[p.teamId] = (teamCounts[p.teamId] || 0) + 1;
          spent += p.credits;
        }
      }
    }

    // Pass 2: Fill remaining slots up to 11 with highest scoring value within budget
    for (const p of sorted) {
      if (selected.length >= 11) break;
      const slotsLeft = 11 - selected.length - 1;
      if (canAdd(p, slotsLeft, 6.5)) {
        selected.push(p);
        selectedIds.add(p.playerId);
        roleCounts[p.role]++;
        teamCounts[p.teamId] = (teamCounts[p.teamId] || 0) + 1;
        spent += p.credits;
      }
    }

    // Fallback pass without min-credit reserve or strict role max if small pool couldn't fill 11
    if (selected.length < 11) {
      const cheaperFirst = [...pool].sort((a, b) => a.credits - b.credits);
      for (const p of cheaperFirst) {
        if (selected.length >= 11) break;
        if (!selectedIds.has(p.playerId) && spent + p.credits <= budget) {
          selected.push(p);
          selectedIds.add(p.playerId);
          roleCounts[p.role]++;
          teamCounts[p.teamId] = (teamCounts[p.teamId] || 0) + 1;
          spent += p.credits;
        }
      }
    }

    if (selected.length < 11) return null;

    return {
      strategy,
      label,
      ...this.summarizeCustomXI(selected, undefined, undefined, budget),
    };
  }

  private summarizeCustomXI(
    players: FantasyPoolPlayer[],
    captainId?: string,
    viceCaptainId?: string,
    budget = 100
  ) {
    const byPoints = [...players].sort((a, b) => b.projectedPoints - a.projectedPoints);
    const cap = players.find((p) => p.playerId === captainId) || byPoints[0];
    const vc = players.find((p) => p.playerId === viceCaptainId && p.playerId !== cap?.playerId) || byPoints[1] || cap;

    const totalCredits = parseFloat(players.reduce((s, p) => s + p.credits, 0).toFixed(1));
    let totalPts = 0;
    const roleBreakdown: Record<FantasyRole, number> = { WK: 0, BAT: 0, AR: 0, BOWL: 0 };
    const teamMap = new Map<string, number>();

    for (const p of players) {
      const mult = p.playerId === cap?.playerId ? 2.0 : p.playerId === vc?.playerId ? 1.5 : 1.0;
      totalPts += p.projectedPoints * mult;
      roleBreakdown[p.role] = (roleBreakdown[p.role] || 0) + 1;
      teamMap.set(p.teamName, (teamMap.get(p.teamName) || 0) + 1);
    }

    return {
      totalCredits,
      remainingBudget: parseFloat((budget - totalCredits).toFixed(1)),
      projectedTotalPoints: parseFloat(totalPts.toFixed(1)),
      captain: { playerId: cap?.playerId || '', name: cap?.name || 'N/A', multiplier: 2.0 },
      viceCaptain: { playerId: vc?.playerId || '', name: vc?.name || 'N/A', multiplier: 1.5 },
      roleBreakdown,
      teamBreakdown: Array.from(teamMap.entries()).map(([teamName, count]) => ({ teamName, count })),
      players,
    };
  }

  private calculateSingleMatchPoints(log: any): number {
    const runs = Number(log.batting?.runs) || 0;
    const fours = Number(log.batting?.fours) || 0;
    const sixes = Number(log.batting?.sixes) || 0;
    const wickets = Number(log.bowling?.wickets) || 0;
    const maidens = Number(log.bowling?.maidens) || 0;
    const catches = Number(log.fielding?.catches) || 0;
    const stumpings = Number(log.fielding?.stumpings) || 0;
    const runOuts = Number(log.fielding?.runOuts) || 0;

    let pts = runs + fours * 1 + sixes * 2 + wickets * 25 + maidens * 8 + catches * 8 + stumpings * 12 + runOuts * 10;
    if (runs >= 100) pts += 16;
    else if (runs >= 50) pts += 8;
    if (wickets >= 5) pts += 16;
    else if (wickets >= 3) pts += 8;
    return pts;
  }

  private calculateFantasyMatchPoints(totals: {
    runs: number;
    fours: number;
    sixes: number;
    wickets: number;
    maidens: number;
    catches: number;
    stumpings: number;
    runOuts: number;
    matches: number;
  }): number {
    const total =
      totals.runs +
      totals.fours +
      totals.sixes * 2 +
      totals.wickets * 25 +
      totals.maidens * 8 +
      totals.catches * 8 +
      totals.stumpings * 12 +
      totals.runOuts * 10;
    return total / Math.max(1, totals.matches);
  }
}

export default new FantasyBuilderService();
