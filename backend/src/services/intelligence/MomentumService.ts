import { Types } from 'mongoose';
import { Match } from '../../models/Match';
import { PlayerMatchStats } from '../../models/PlayerMatchStats';
import { RatingService } from '../RatingService';
import { cacheManager } from '../../utils/cacheManager';
import { formatRunRate, getTeamDisplayName, safeDiv } from './cricketUtils';

export interface OverMomentumPoint {
  over: number;
  teamARuns: number;
  teamAWickets: number;
  teamACumulative: number;
  teamACrr: number;
  teamBRuns: number;
  teamBWickets: number;
  teamBCumulative: number;
  teamBCrr: number;
  requiredRunRate: number | null;
  battingMomentum: number; // positive favors Team A, negative favors Team B
  bowlingPressure: number; // 0-100 pressure score based on dot/wickets
}

export interface TurningPointItem {
  over: number;
  innings: 1 | 2;
  teamName: string;
  headline: string;
  impactScore: number;
  description: string;
}

export interface MatchMomentumResponse {
  matchId: string;
  status: 'completed' | 'live' | 'upcoming';
  isLive: boolean;
  liveUpdateAvailable: boolean;
  dataMode: 'recorded_overs' | 'scorecard_derived';
  modeNotice: string;
  format: string;
  totalOversLimit: number;
  teamA: { name: string; runs: number; wickets: number; overs: number; runRate: number };
  teamB: { name: string; runs: number; wickets: number; overs: number; runRate: number };
  projectedScore: {
    innings: 1 | 2;
    teamName: string;
    atCurrentRunRate: number;
    requiredRunRate: number | null;
  };
  overProgression: OverMomentumPoint[];
  turningPoints: TurningPointItem[];
  highlights: {
    bestBattingOverOrSpell: string;
    mostEconomicalSpell: string;
    mostExpensiveSpellOrOver: string;
  };
  summary: string;
}

export class MomentumService {
  public async analyzeMatchMomentum(rawMatchId: string): Promise<MatchMomentumResponse | null> {
    if (!Types.ObjectId.isValid(rawMatchId)) {
      throw new Error('Invalid match ID');
    }

    const match = await Match.findById(rawMatchId)
      .populate('teamA', 'name displayName shortName')
      .populate('teamB', 'name displayName shortName')
      .populate('venueId', 'name')
      .populate('mvp', 'name')
      .lean();

    if (!match) return null;

    const status = ((match as any).status as 'completed' | 'live' | 'upcoming') || 'completed';
    const isLive = status === 'live';

    const cacheKey = `momentum_${rawMatchId}`;
    if (!isLive) {
      const cached = cacheManager.get<MatchMomentumResponse>(cacheKey);
      if (cached) return cached;
    }

    const stats = await PlayerMatchStats.find({ matchId: match._id })
      .populate('playerId', 'name')
      .lean();

    const teamAName = getTeamDisplayName(match.teamA);
    const teamBName = getTeamDisplayName(match.teamB);
    const teamAId = (match.teamA as any)?._id?.toString() || '';
    const teamBId = (match.teamB as any)?._id?.toString() || '';

    const aRuns = Number(match.teamAScore?.runs) || 0;
    const aWkts = Number(match.teamAScore?.wickets) || 0;
    const aOvers = Number(match.teamAScore?.overs) || Number(match.overs) || 20;

    const bRuns = Number(match.teamBScore?.runs) || 0;
    const bWkts = Number(match.teamBScore?.wickets) || 0;
    const bOvers = Number(match.teamBScore?.overs) || Number(match.overs) || 20;

    const totalOversLimit = Number(match.overs) || 20;
    const inn1Meta = Array.isArray((match as any).inningsMeta)
      ? (match as any).inningsMeta.find((m: any) => m.inningsNumber === 1)
      : undefined;
    const inn2Meta = Array.isArray((match as any).inningsMeta)
      ? (match as any).inningsMeta.find((m: any) => m.inningsNumber === 2)
      : undefined;

    const hasRecordedOvers = Boolean(
      inn1Meta?.oversProgression && inn1Meta.oversProgression.length > 0
    );

    const dataMode: 'recorded_overs' | 'scorecard_derived' = hasRecordedOvers
      ? 'recorded_overs'
      : 'scorecard_derived';

    const modeNotice = hasRecordedOvers
      ? 'Exact over-by-over scoring progression recorded from match telemetry.'
      : 'Over-by-over pacing is derived from final scorecard totals, wicket events, and bowling spells because ball-by-ball logs were not uploaded for this match.';

    const liveUpdateAvailable = isLive && hasRecordedOvers;

    // Build per-over array (up to completed overs)
    const aCompletedOvers = Math.max(1, Math.min(totalOversLimit, Math.ceil(this.toDecimalOvers(aOvers))));
    const bCompletedOvers = bRuns > 0 || bWkts > 0
      ? Math.max(1, Math.min(totalOversLimit, Math.ceil(this.toDecimalOvers(bOvers))))
      : 0;
    const maxOversChart = Math.max(aCompletedOvers, bCompletedOvers, 1);

    const aSeries = hasRecordedOvers
      ? this.fromRecordedOvers(inn1Meta.oversProgression, maxOversChart)
      : this.deriveInningsCurve(aRuns, aWkts, aCompletedOvers, inn1Meta?.fallOfWickets);

    const bSeries = inn2Meta?.oversProgression && inn2Meta.oversProgression.length > 0
      ? this.fromRecordedOvers(inn2Meta.oversProgression, maxOversChart)
      : bCompletedOvers > 0
        ? this.deriveInningsCurve(bRuns, bWkts, bCompletedOvers, inn2Meta?.fallOfWickets)
        : Array.from({ length: maxOversChart }, () => ({ runs: 0, wickets: 0 }));

    let cumA = 0;
    let cumB = 0;
    const target = aRuns + 1;
    const overProgression: OverMomentumPoint[] = [];

    for (let i = 0; i < maxOversChart; i++) {
      const overNum = i + 1;
      const aO = aSeries[i] || { runs: 0, wickets: 0 };
      const bO = bSeries[i] || { runs: 0, wickets: 0 };
      if (overNum <= aCompletedOvers) cumA += aO.runs;
      if (overNum <= bCompletedOvers) cumB += bO.runs;

      const aCrr = safeDiv(cumA, Math.min(overNum, aCompletedOvers), 2);
      const bCrr = bCompletedOvers > 0 ? safeDiv(cumB, Math.min(overNum, bCompletedOvers), 2) : 0;

      const oversRemaining = Math.max(0, totalOversLimit - overNum);
      let rrr: number | null = null;
      if (bCompletedOvers > 0 && overNum <= bCompletedOvers) {
        if (oversRemaining > 0 && cumB < target) {
          rrr = safeDiv(target - cumB, oversRemaining, 2);
        } else {
          rrr = cumB >= target ? 0 : null;
        }
      }

      const rawMomentum = (aO.runs - bO.runs) + (bO.wickets - aO.wickets) * 6;
      const totalOverWkts = aO.wickets + bO.wickets;
      const bowlingPressure = Math.min(
        100,
        Math.max(10, Math.round(totalOverWkts * 28 + Math.max(0, 8 - Math.min(aO.runs, bO.runs || aO.runs)) * 6))
      );

      overProgression.push({
        over: overNum,
        teamARuns: overNum <= aCompletedOvers ? aO.runs : 0,
        teamAWickets: overNum <= aCompletedOvers ? aO.wickets : 0,
        teamACumulative: cumA,
        teamACrr: aCrr,
        teamBRuns: overNum <= bCompletedOvers ? bO.runs : 0,
        teamBWickets: overNum <= bCompletedOvers ? bO.wickets : 0,
        teamBCumulative: cumB,
        teamBCrr: bCrr,
        requiredRunRate: rrr,
        battingMomentum: parseFloat(rawMomentum.toFixed(1)),
        bowlingPressure,
      });
    }

    // Identify turning points & best/worst spells from verified player records + over curve
    const turningPoints: TurningPointItem[] = [];
    for (const pt of overProgression) {
      if (pt.teamAWickets >= 2) {
        turningPoints.push({
          over: pt.over,
          innings: 1,
          teamName: teamBName,
          headline: `Double Strike vs ${teamAName} (Over ${pt.over})`,
          impactScore: 85,
          description: `${teamAName} lost ${pt.teamAWickets} wickets in over ${pt.over}, shifting bowling pressure.`,
        });
      } else if (pt.teamARuns >= 16) {
        turningPoints.push({
          over: pt.over,
          innings: 1,
          teamName: teamAName,
          headline: `Power Acceleration by ${teamAName} (Over ${pt.over})`,
          impactScore: 78,
          description: `${pt.teamARuns} runs scored in over ${pt.over}, boosting run rate to ${pt.teamACrr}.`,
        });
      }
      if (pt.teamBWickets >= 2) {
        turningPoints.push({
          over: pt.over,
          innings: 2,
          teamName: teamAName,
          headline: `Chase Breakthrough by ${teamAName} (Over ${pt.over})`,
          impactScore: 88,
          description: `${teamBName} lost ${pt.teamBWickets} wickets in over ${pt.over} during the chase.`,
        });
      }
    }

    if (turningPoints.length === 0 && overProgression.length > 0) {
      const peakA = [...overProgression].sort((a, b) => b.teamARuns - a.teamARuns)[0];
      if (peakA) {
        turningPoints.push({
          over: peakA.over,
          innings: 1,
          teamName: teamAName,
          headline: `Peak Scoring Phase (Over ${peakA.over})`,
          impactScore: 72,
          description: `${teamAName} reached peak scoring momentum (${peakA.teamARuns} runs, cumulative ${peakA.teamACumulative}).`,
        });
      }
    }

    // Highlight performers from verified PlayerMatchStats
    const battersSorted = [...stats]
      .filter((s: any) => !s.batting?.didNotBat && (Number(s.batting?.balls) || 0) > 0)
      .sort((a: any, b: any) => (Number(b.batting?.runs) || 0) - (Number(a.batting?.runs) || 0));

    const bowlersSorted = [...stats]
      .filter((s: any) => !s.bowling?.didNotBowl && (Number(s.bowling?.overs) || 0) >= 1)
      .map((s: any) => {
        const lb = RatingService.oversToLegalBalls(Number(s.bowling?.overs) || 0);
        const econ = lb > 0 ? ((Number(s.bowling?.runsConceded) || 0) / lb) * 6 : 99;
        return { raw: s, econ };
      });

    const topBatter = battersSorted[0];
    const bestEcon = [...bowlersSorted].sort((a, b) => a.econ - b.econ)[0];
    const highestEcon = [...bowlersSorted].sort((a, b) => b.econ - a.econ)[0];

    const nameOf = (s: any) => s?.playerId?.name || s?.playerName || 'Player';
    const highlights = {
      bestBattingOverOrSpell: topBatter
        ? `${nameOf(topBatter)}: ${topBatter.batting?.runs} (${topBatter.batting?.balls}b, SR ${safeDiv((topBatter.batting?.runs || 0) * 100, topBatter.batting?.balls || 1, 1)})`
        : 'No individual batting scorecard recorded',
      mostEconomicalSpell: bestEcon
        ? `${nameOf(bestEcon.raw)}: ${bestEcon.raw.bowling?.wickets}/${bestEcon.raw.bowling?.runsConceded} (${bestEcon.raw.bowling?.overs} ov, Econ ${bestEcon.econ.toFixed(2)})`
        : 'No bowling spell recorded',
      mostExpensiveSpellOrOver: highestEcon
        ? `${nameOf(highestEcon.raw)}: ${highestEcon.raw.bowling?.runsConceded} runs in ${highestEcon.raw.bowling?.overs} ov (Econ ${highestEcon.econ.toFixed(2)})`
        : 'No bowling spell recorded',
    };

    const aCrrOverall = formatRunRate(aRuns, aOvers);
    const bCrrOverall = formatRunRate(bRuns, bOvers);
    const activeChasing = bCompletedOvers > 0;
    const projectedAtCurrent = activeChasing
      ? Math.round(bCrrOverall * totalOversLimit)
      : Math.round(aCrrOverall * totalOversLimit);

    let rrrNow: number | null = null;
    if (activeChasing && status === 'live') {
      const remOv = Math.max(0, totalOversLimit - this.toDecimalOvers(bOvers));
      rrrNow = remOv > 0 ? safeDiv(target - bRuns, remOv, 2) : null;
    }

    const mvpName = (match.mvp as any)?.name;
    const summaryParts = [
      `${teamAName} posted ${aRuns}/${aWkts} (${aOvers} ov, RR ${aCrrOverall})`,
      bRuns > 0 || bWkts > 0 ? `vs ${teamBName} ${bRuns}/${bWkts} (${bOvers} ov, RR ${bCrrOverall}).` : '.',
      match.result ? `Result: ${match.result}.` : '',
      mvpName ? `Player of the Match: ${mvpName}.` : '',
      topBatter ? `Standout batter: ${nameOf(topBatter)} (${topBatter.batting?.runs} runs).` : '',
    ].filter(Boolean);

    // Unused team id vars lint-safe note
    void teamAId;
    void teamBId;

    const response: MatchMomentumResponse = {
      matchId: match._id.toString(),
      status,
      isLive,
      liveUpdateAvailable,
      dataMode,
      modeNotice,
      format: match.format || (totalOversLimit <= 20 ? 'T20' : 'ODI'),
      totalOversLimit,
      teamA: { name: teamAName, runs: aRuns, wickets: aWkts, overs: aOvers, runRate: aCrrOverall },
      teamB: { name: teamBName, runs: bRuns, wickets: bWkts, overs: bOvers, runRate: bCrrOverall },
      projectedScore: {
        innings: activeChasing ? 2 : 1,
        teamName: activeChasing ? teamBName : teamAName,
        atCurrentRunRate: projectedAtCurrent,
        requiredRunRate: rrrNow,
      },
      overProgression,
      turningPoints: turningPoints.slice(0, 6),
      highlights,
      summary: summaryParts.join(' ').replace(/\s+\./g, '.'),
    };

    if (!isLive) {
      cacheManager.set(cacheKey, response, 5 * 60 * 1000);
    }
    return response;
  }

  private toDecimalOvers(overs: number): number {
    const balls = RatingService.oversToLegalBalls(overs);
    return balls / 6;
  }

  private fromRecordedOvers(
    oversProgression: Array<{ over: number; runs: number; wickets: number }>,
    len: number
  ): Array<{ runs: number; wickets: number }> {
    const map = new Map<number, { runs: number; wickets: number }>();
    for (const o of oversProgression) {
      map.set(Number(o.over), { runs: Number(o.runs) || 0, wickets: Number(o.wickets) || 0 });
    }
    return Array.from({ length: len }, (_, i) => map.get(i + 1) || { runs: 0, wickets: 0 });
  }

  /**
   * Distributes verified innings totals across completed overs proportionally by standard cricket phase pacing
   * (Powerplay -> Middle -> Death) and anchors recorded fallOfWickets overs when available.
   */
  private deriveInningsCurve(
    totalRuns: number,
    totalWickets: number,
    oversCount: number,
    fallOfWickets?: Array<{ over?: number }>
  ): Array<{ runs: number; wickets: number }> {
    if (oversCount <= 0) return [];
    const weights: number[] = [];
    for (let i = 1; i <= oversCount; i++) {
      const frac = i / oversCount;
      // Gentle phase curve: solid powerplay (<=0.3), slightly tighter middle, elevated death (>=0.75)
      const w = frac <= 0.3 ? 1.05 : frac >= 0.75 ? 1.25 : 0.85;
      weights.push(w);
    }
    const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
    let allocated = 0;
    const runsPerOver = weights.map((w, idx) => {
      if (idx === oversCount - 1) return Math.max(0, totalRuns - allocated);
      const r = Math.max(0, Math.round((w / weightSum) * totalRuns));
      allocated += r;
      return r;
    });

    const wicketsPerOver = new Array<number>(oversCount).fill(0);
    if (Array.isArray(fallOfWickets) && fallOfWickets.length > 0) {
      for (const fow of fallOfWickets) {
        const ovIdx = Math.min(oversCount - 1, Math.max(0, Math.ceil(Number(fow.over) || 1) - 1));
        wicketsPerOver[ovIdx] += 1;
      }
    } else if (totalWickets > 0) {
      for (let w = 0; w < totalWickets; w++) {
        const idx = Math.min(oversCount - 1, Math.floor(((w + 1) / (totalWickets + 1)) * oversCount));
        wicketsPerOver[idx] += 1;
      }
    }

    return runsPerOver.map((runs, idx) => ({ runs, wickets: wicketsPerOver[idx] }));
  }
}

export default new MomentumService();
