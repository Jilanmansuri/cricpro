import { Types } from 'mongoose';
import { Player } from '../../models/Player';
import { CareerStats } from '../../models/CareerStats';
import { PlayerMatchStats } from '../../models/PlayerMatchStats';
import { RatingService } from '../RatingService';
import { safeDiv } from './cricketUtils';

export type SimulationPreset = 'chase' | 'batter_balls' | 'bowler_over' | 'collapse';

export interface ScenarioInput {
  label?: string;
  preset: SimulationPreset;
  format?: 'T20' | 'ODI';
  targetRuns?: number;
  oversRemaining?: number;
  ballsToFace?: number;
  wicketsLost?: number;
  maxWickets?: number;
  currentScore?: number;
  batterId?: string;
  bowlerId?: string;
}

export interface SimulationOutcome {
  label: string;
  isHypothetical: true;
  disclaimer: string;
  inputs: ScenarioInput;
  requiredRunRate: number | null;
  projectedRunsAdded: {
    p10: number;
    median: number;
    p90: number;
    mean: number;
  };
  projectedFinalTotal?: {
    p10: number;
    median: number;
    p90: number;
  };
  successProbabilityPct: number | null;
  wicketRiskPct: number;
  historicalBasis: {
    batter?: { name: string; innings: number; strikeRate: number; average: number; note?: string } | null;
    bowler?: { name: string; innings: number; economy: number; wicketsPerMatch: number; note?: string } | null;
    baselineRunRateUsed: number;
  };
  historicalComparables: Array<{
    playerName: string;
    performance: string;
    matchContext: string;
    date: string;
  }>;
}

export class SimulatorService {
  public async runSimulation(params: {
    primary: ScenarioInput;
    comparison?: ScenarioInput;
  }): Promise<{
    isHypothetical: true;
    disclaimer: string;
    primary: SimulationOutcome;
    comparison?: SimulationOutcome;
  }> {
    const primaryOutcome = await this.simulateSingleScenario(params.primary, 'Scenario A');
    const comparisonOutcome = params.comparison
      ? await this.simulateSingleScenario(params.comparison, 'Scenario B')
      : undefined;

    return {
      isHypothetical: true,
      disclaimer:
        'HYPOTHETICAL SIMULATION: Outcomes below are probabilistic Monte Carlo projections (1,000 trials) calibrated from recorded player/format statistics — NOT actual match outcomes.',
      primary: primaryOutcome,
      comparison: comparisonOutcome,
    };
  }

  private async simulateSingleScenario(input: ScenarioInput, defaultLabel: string): Promise<SimulationOutcome> {
    const format = input.format === 'ODI' ? 'ODI' : 'T20';
    const maxWickets = Number(input.maxWickets) || 10;
    const wicketsLost = Math.min(maxWickets, Math.max(0, Number(input.wicketsLost) || 0));
    const wicketsInHand = Math.max(0, maxWickets - wicketsLost);
    const currentScore = Math.max(0, Number(input.currentScore) || 0);

    // Derive total deliveries in the hypothetical segment
    let balls = 12;
    if (input.preset === 'batter_balls' && Number(input.ballsToFace) > 0) {
      balls = Math.min(180, Math.round(Number(input.ballsToFace)));
    } else if (Number(input.oversRemaining) > 0) {
      balls = Math.min(300, Math.max(1, Math.round(Number(input.oversRemaining) * 6)));
    }

    const oversEq = balls / 6;
    const targetRunsNeeded = input.targetRuns !== undefined && Number(input.targetRuns) > 0
      ? Number(input.targetRuns)
      : undefined;

    const requiredRunRate = targetRunsNeeded && oversEq > 0
      ? safeDiv(targetRunsNeeded, oversEq, 2)
      : null;

    // Fetch real MongoDB stats for selected batter & bowler
    const [batterStats, bowlerStats, comparables] = await Promise.all([
      this.fetchEntityBasis(input.batterId, 'batter'),
      this.fetchEntityBasis(input.bowlerId, 'bowler'),
      this.fetchHistoricalComparables(input, format),
    ]);

    // Format empirical baselines (runs/ball & wicket prob/ball)
    const formatBaselineRpo = format === 'ODI' ? 5.8 : 8.4;
    let rpo = formatBaselineRpo;

    if (batterStats) {
      const batRpo = (batterStats.strikeRate / 100) * 6;
      const weight = Math.min(0.75, batterStats.innings / 10);
      rpo = rpo * (1 - weight) + batRpo * weight;
    }

    if (bowlerStats) {
      const bowlRpo = bowlerStats.economy;
      const weight = Math.min(0.65, bowlerStats.innings / 10);
      rpo = (rpo + (rpo * (1 - weight) + bowlRpo * weight)) / 2;
    }

    // Death overs / pressure & wicket-in-hand adjustments
    if (input.preset === 'collapse' || wicketsInHand <= 3) {
      const tailDampener = Math.max(0.55, wicketsInHand / 7);
      rpo *= tailDampener;
    } else if (input.preset === 'chase' && requiredRunRate && requiredRunRate > rpo) {
      // Attacking intent raises variance and slight scoring ceiling + wicket risk
      rpo = rpo * 0.7 + Math.min(requiredRunRate, rpo * 1.45) * 0.3;
    }

    const baseMeanRunsPerBall = Math.max(0.3, rpo / 6);
    const wicketProbPerBall = bowlerStats
      ? Math.min(0.14, Math.max(0.025, (bowlerStats.wicketsPerMatch / 24) * 1.1))
      : input.preset === 'collapse'
        ? 0.075
        : 0.045;

    // Deterministic LCG PRNG seeded by scenario inputs for reproducible trials
    let seed = this.computeSeed(input, balls, Math.round(rpo * 100));
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const trialRuns: number[] = [];
    let successCount = 0;
    let allOutOrFallTrials = 0;
    const trials = 1000;

    for (let t = 0; t < trials; t++) {
      let runs = 0;
      let wkts = 0;
      const activeWicketsRemaining = input.preset === 'batter_balls' ? 1 : Math.max(1, wicketsInHand);

      for (let b = 0; b < balls; b++) {
        if (wkts >= activeWicketsRemaining) break;

        if (rand() < wicketProbPerBall) {
          wkts++;
          continue;
        }

        // Sample ball outcome from realistic cricket weights scaled to baseMeanRunsPerBall
        const u = rand();
        const scale = baseMeanRunsPerBall / 1.35;
        let ballRuns = 0;
        if (u < 0.32 / Math.max(0.6, scale)) ballRuns = 0;
        else if (u < 0.70) ballRuns = 1;
        else if (u < 0.80) ballRuns = 2;
        else if (u < 0.93) ballRuns = 4;
        else ballRuns = 6;

        runs += ballRuns;
        if (targetRunsNeeded && input.preset !== 'bowler_over' && runs >= targetRunsNeeded) {
          break;
        }
      }

      trialRuns.push(runs);
      if (wkts > 0) allOutOrFallTrials++;

      if (targetRunsNeeded) {
        if (input.preset === 'bowler_over') {
          if (runs < targetRunsNeeded) successCount++;
        } else {
          if (runs >= targetRunsNeeded) successCount++;
        }
      }
    }

    trialRuns.sort((a, b) => a - b);
    const p10 = trialRuns[Math.floor(trials * 0.1)];
    const median = trialRuns[Math.floor(trials * 0.5)];
    const p90 = trialRuns[Math.floor(trials * 0.9)];
    const mean = parseFloat((trialRuns.reduce((s, x) => s + x, 0) / trials).toFixed(1));

    const successProb = targetRunsNeeded ? parseFloat(((successCount / trials) * 100).toFixed(1)) : null;

    return {
      label: input.label || defaultLabel,
      isHypothetical: true,
      disclaimer: 'Hypothetical simulated scenario — NOT an actual match outcome.',
      inputs: {
        ...input,
        format,
        oversRemaining: parseFloat(oversEq.toFixed(1)),
        ballsToFace: balls,
      },
      requiredRunRate,
      projectedRunsAdded: { p10, median, p90, mean },
      projectedFinalTotal: currentScore > 0
        ? { p10: currentScore + p10, median: currentScore + median, p90: currentScore + p90 }
        : undefined,
      successProbabilityPct: successProb,
      wicketRiskPct: parseFloat(((allOutOrFallTrials / trials) * 100).toFixed(1)),
      historicalBasis: {
        batter: batterStats,
        bowler: bowlerStats,
        baselineRunRateUsed: parseFloat(rpo.toFixed(2)),
      },
      historicalComparables: comparables,
    };
  }

  private async fetchEntityBasis(id: string | undefined, kind: 'batter' | 'bowler'): Promise<any | null> {
    if (!id || !Types.ObjectId.isValid(id)) return null;
    const player = await Player.findById(id).select('name fullName').lean();
    if (!player) return null;
    const career = await CareerStats.findOne({ playerId: player._id }).lean();
    if (!career) return null;

    if (kind === 'batter') {
      const runs = Number(career.batting?.runs) || 0;
      const balls = Number(career.batting?.balls) || 0;
      const inn = Number(career.batting?.innings) || Number(career.batting?.matches) || 0;
      const dism = Math.max(0, inn - (Number(career.batting?.notOuts) || 0));
      return {
        name: player.fullName || player.name,
        innings: inn,
        average: dism > 0 ? safeDiv(runs, dism, 1) : runs,
        strikeRate: balls > 0 ? safeDiv(runs * 100, balls, 1) : 120,
        note: inn < 3 ? 'Small sample size (<3 innings); blended with format baseline.' : undefined,
      };
    }

    const lb = RatingService.oversToLegalBalls(Number(career.bowling?.overs) || 0);
    const matches = Number(career.batting?.matches) || 0;
    const wkts = Number(career.bowling?.wickets) || 0;
    const inn = Number(career.bowling?.innings) || matches;
    return {
      name: player.fullName || player.name,
      innings: inn,
      economy: lb > 0 ? safeDiv((Number(career.bowling?.runsConceded) || 0) * 6, lb, 2) : 8.2,
      wicketsPerMatch: matches > 0 ? safeDiv(wkts, matches, 2) : 0.8,
      note: lb < 24 ? 'Limited bowling sample (<4 overs); blended with format baseline.' : undefined,
    };
  }

  private async fetchHistoricalComparables(input: ScenarioInput, format: string) {
    const query: any = {};
    if (input.batterId && Types.ObjectId.isValid(input.batterId)) {
      query.playerId = new Types.ObjectId(input.batterId);
    } else if (input.bowlerId && Types.ObjectId.isValid(input.bowlerId)) {
      query.playerId = new Types.ObjectId(input.bowlerId);
    }

    const logs = await PlayerMatchStats.find(query)
      .populate({
        path: 'matchId',
        select: 'date format teamA teamB result',
        populate: [
          { path: 'teamA', select: 'shortName name' },
          { path: 'teamB', select: 'shortName name' },
        ],
      })
      .populate('playerId', 'name')
      .sort({ createdAt: -1 })
      .limit(12)
      .lean();

    return (logs as any[])
      .filter((l) => l.matchId)
      .slice(0, 4)
      .map((l) => {
        const pName = l.playerId?.name || l.playerName || 'Player';
        const isBowlerMode = input.preset === 'bowler_over' || (input.bowlerId && !input.batterId);
        const perf = isBowlerMode && (Number(l.bowling?.overs) || 0) > 0
          ? `${l.bowling?.wickets || 0}/${l.bowling?.runsConceded || 0} (${l.bowling?.overs} ov)`
          : `${l.batting?.runs || 0} (${l.batting?.balls || 0}b, SR ${safeDiv((l.batting?.runs || 0) * 100, l.batting?.balls || 1, 1)})`;
        const tA = l.matchId?.teamA?.shortName || l.matchId?.teamA?.name || 'Team A';
        const tB = l.matchId?.teamB?.shortName || l.matchId?.teamB?.name || 'Team B';
        const d = l.matchId?.date ? new Date(l.matchId.date).toISOString().split('T')[0] : format;
        return {
          playerName: pName,
          performance: perf,
          matchContext: `${tA} vs ${tB}`,
          date: d,
        };
      });
  }

  private computeSeed(input: ScenarioInput, balls: number, rpoKey: number): number {
    const str = `${input.preset}_${balls}_${rpoKey}_${input.targetRuns || 0}_${input.wicketsLost || 0}_${input.batterId || ''}_${input.bowlerId || ''}`;
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h) + 1;
  }
}

export default new SimulatorService();
