import { GoogleGenAI } from '@google/genai';
import { Types } from 'mongoose';
import { Player } from '../../models/Player';
import { CareerStats } from '../../models/CareerStats';
import { PlayerMatchStats } from '../../models/PlayerMatchStats';
import { Match } from '../../models/Match';
import { Team } from '../../models/Team';
import { Tournament } from '../../models/Tournament';
import { PointsTable } from '../../models/PointsTable';
import { RatingService } from '../RatingService';
import {
  buildOwnerFilter,
  getTeamDisplayName,
  normalizeMatchFormat,
  safeDiv,
} from './cricketUtils';

export interface AnalystMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AnalystRequest {
  question: string;
  history?: AnalystMessage[];
  context?: {
    playerId?: string;
    teamId?: string;
    matchId?: string;
    tournamentId?: string;
  };
  userId?: Types.ObjectId | string;
}

export interface AnalystStructuredResponse {
  answer: string;
  engine: 'gemini-grounded' | 'database-deterministic';
  verifiedFactsCount: number;
  dataLimitations: string[];
  comparisonTable?: {
    title: string;
    headers: string[];
    rows: string[][];
  } | null;
  chartData?: {
    title: string;
    unit?: string;
    items: Array<{ label: string; value: number; secondaryValue?: number }>;
  } | null;
  followUpSuggestions: string[];
}

export class AiAnalystService {
  private getAiClient(): GoogleGenAI | null {
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    return apiKey ? new GoogleGenAI({ apiKey }) : null;
  }

  public async answerQuestion(req: AnalystRequest): Promise<AnalystStructuredResponse> {
    const question = String(req.question || '').trim();
    if (!question) {
      throw new Error('Question is required.');
    }

    const dbContext = await this.buildVerifiedContext(question, req);
    const ai = this.getAiClient();

    if (!ai) {
      return this.buildDeterministicFallback(question, dbContext, 'Gemini API key is not configured; generated statistical answer directly from verified database records.');
    }

    const historyText = (req.history || [])
      .slice(-6)
      .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
      .join('\n');

    const systemPrompt = `You are CricPro AI Cricket Analyst. You answer questions strictly and exclusively from the verified MongoDB JSON data provided below.

CRITICAL INTEGRITY RULES:
1. NEVER invent, guess, or recall external statistics, matches, strike rates, averages, or splits not explicitly present in VERIFIED_DATABASE_CONTEXT.
2. If a user asks for statistics that are NOT in VERIFIED_DATABASE_CONTEXT (for example: pace vs spin splits, left-arm vs right-arm matchups, ball-by-ball dot-ball percentages, or players with zero matches in DB), state that specific data gap clearly in both "answer" and "dataLimitations".
3. Cite exact verified numbers (runs, balls, average, strike rate, wickets, economy, matches) when explaining conclusions.
4. Distinguish objective stats from qualitative interpretation.
5. Return ONLY a valid JSON object (no markdown fences) matching this exact schema:
{
  "answer": "Clear, analytical statistical response grounded in the JSON context.",
  "dataLimitations": ["Any missing metrics or sample-size caveats relevant to the question"],
  "comparisonTable": {
    "title": "Optional comparison title",
    "headers": ["Metric", "Entity 1", "Entity 2"],
    "rows": [["Runs", "420", "380"]]
  },
  "chartData": {
    "title": "Optional visual metric chart title",
    "unit": "SR / Runs / Econ",
    "items": [{ "label": "Player A", "value": 148.2 }]
  },
  "followUpSuggestions": ["Short follow-up question 1", "Short follow-up question 2", "Short follow-up question 3"]
}
Set "comparisonTable" and "chartData" to null if not applicable. Every number in comparisonTable and chartData MUST come verbatim from VERIFIED_DATABASE_CONTEXT.`;

    const userPrompt = `CONVERSATION_HISTORY:
${historyText || '(New conversation)'}

CURRENT_QUESTION:
${question}

VERIFIED_DATABASE_CONTEXT:
${JSON.stringify(dbContext)}`;

    const callModel = async (model: string): Promise<string> => {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.15,
        },
      });
      return response.text || '';
    };

    try {
      let text = '';
      try {
        text = await callModel('gemini-2.5-flash');
      } catch (primaryErr: any) {
        console.warn('[AiAnalyst] gemini-2.5-flash failed, trying fallback gemini-3.6-flash:', primaryErr?.message);
        text = await callModel('gemini-3.6-flash');
      }

      let cleaned = text.trim();
      if (cleaned.startsWith('```')) {
        cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      }
      const parsed = JSON.parse(cleaned);

      return {
        answer: String(parsed.answer || 'Unable to synthesize answer from verified database records.'),
        engine: 'gemini-grounded',
        verifiedFactsCount: dbContext.meta.verifiedRecordsCount,
        dataLimitations: Array.isArray(parsed.dataLimitations) ? parsed.dataLimitations : dbContext.meta.knownLimitations,
        comparisonTable: parsed.comparisonTable || null,
        chartData: parsed.chartData || null,
        followUpSuggestions: Array.isArray(parsed.followUpSuggestions) && parsed.followUpSuggestions.length > 0
          ? parsed.followUpSuggestions.slice(0, 3)
          : ['Compare top two strike rates in T20', 'Who has the best bowling economy?', 'Show recent tournament leaders'],
      };
    } catch (err: any) {
      console.warn('[AiAnalyst] Gemini call failed, falling back to deterministic DB summary:', err?.message);
      return this.buildDeterministicFallback(
        question,
        dbContext,
        'Gemini narrative engine was temporarily unreachable; displaying verified MongoDB statistics directly.'
      );
    }
  }

  private async buildVerifiedContext(question: string, req: AnalystRequest) {
    const ownerFilter = buildOwnerFilter(req.userId);
    const combinedText = `${question} ${(req.history || []).map((h) => h.content).join(' ')}`.toLowerCase();

    const players = await Player.find(ownerFilter)
      .select('_id name fullName country role aliases')
      .limit(200)
      .lean();
    const playerIds = players.map((p) => p._id);

    const careers = await CareerStats.find({ playerId: { $in: playerIds } }).lean();
    const careerMap = new Map(careers.map((c: any) => [c.playerId.toString(), c]));

    // Identify explicitly mentioned players or context playerId
    const matchedPlayers: any[] = [];
    const seenIds = new Set<string>();

    if (req.context?.playerId && Types.ObjectId.isValid(req.context.playerId)) {
      const p = players.find((pl) => pl._id.toString() === req.context?.playerId);
      if (p) {
        matchedPlayers.push(p);
        seenIds.add(p._id.toString());
      }
    }

    for (const p of players as any[]) {
      if (seenIds.has(p._id.toString())) continue;
      const names = [p.name, p.fullName, ...(p.aliases || [])].filter(Boolean).map((n: string) => n.toLowerCase());
      const tokens = (p.fullName || p.name || '').toLowerCase().split(/\s+/).filter((t: string) => t.length >= 4);
      const isDirectMatch = names.some((n: string) => combinedText.includes(n));
      const isLastNameMatch = tokens.length > 0 && tokens.some((t: string) => combinedText.includes(t));
      if (isDirectMatch || isLastNameMatch) {
        matchedPlayers.push(p);
        seenIds.add(p._id.toString());
      }
    }

    // Format splits for matched players from PlayerMatchStats
    const matchedIds = matchedPlayers.slice(0, 6).map((p) => p._id);
    const matchedLogs = matchedIds.length > 0
      ? await PlayerMatchStats.find({ playerId: { $in: matchedIds } })
          .populate('matchId', 'date format overs result venueId')
          .lean()
      : [];

    const playerSummaries = matchedPlayers.slice(0, 6).map((p: any) => {
      const c: any = careerMap.get(p._id.toString());
      const logs = (matchedLogs as any[]).filter((l) => l.playerId.toString() === p._id.toString());
      const byFormat: Record<string, any> = {};

      for (const l of logs) {
        if (!l.matchId) continue;
        const fmt = normalizeMatchFormat(l.matchId);
        byFormat[fmt] = byFormat[fmt] || { matches: 0, innings: 0, notOuts: 0, runs: 0, balls: 0, fours: 0, sixes: 0, wickets: 0, runsConceded: 0, legalBalls: 0 };
        const bucket = byFormat[fmt];
        bucket.matches++;
        if (!l.batting?.didNotBat) {
          bucket.innings++;
          bucket.runs += Number(l.batting?.runs) || 0;
          bucket.balls += Number(l.batting?.balls) || 0;
          bucket.fours += Number(l.batting?.fours) || 0;
          bucket.sixes += Number(l.batting?.sixes) || 0;
          if ((l.batting?.outStatus || '').toLowerCase() === 'not_out') bucket.notOuts++;
        }
        if (!l.bowling?.didNotBowl && (Number(l.bowling?.overs) || 0) > 0) {
          bucket.legalBalls += RatingService.oversToLegalBalls(Number(l.bowling?.overs) || 0);
          bucket.runsConceded += Number(l.bowling?.runsConceded) || 0;
          bucket.wickets += Number(l.bowling?.wickets) || 0;
        }
      }

      for (const fmt of Object.keys(byFormat)) {
        const b = byFormat[fmt];
        const dism = Math.max(0, b.innings - b.notOuts);
        b.average = dism > 0 ? safeDiv(b.runs, dism, 2) : b.runs;
        b.strikeRate = b.balls > 0 ? safeDiv(b.runs * 100, b.balls, 2) : 0;
        b.economy = b.legalBalls > 0 ? safeDiv(b.runsConceded * 6, b.legalBalls, 2) : 0;
        delete b.legalBalls;
      }

      const runs = Number(c?.batting?.runs) || 0;
      const balls = Number(c?.batting?.balls) || 0;
      const inn = Number(c?.batting?.innings) || Number(c?.batting?.matches) || 0;
      const dism = Math.max(0, inn - (Number(c?.batting?.notOuts) || 0));
      const lb = RatingService.oversToLegalBalls(Number(c?.bowling?.overs) || 0);

      return {
        playerId: p._id.toString(),
        name: p.fullName || p.name,
        country: p.country || '',
        career: {
          matches: Number(c?.batting?.matches) || 0,
          runs,
          balls,
          average: dism > 0 ? safeDiv(runs, dism, 2) : runs,
          strikeRate: balls > 0 ? safeDiv(runs * 100, balls, 2) : 0,
          fifties: Number(c?.batting?.fifties) || 0,
          hundreds: Number(c?.batting?.hundreds) || 0,
          highestScore: Number(c?.batting?.highestScore) || 0,
          wickets: Number(c?.bowling?.wickets) || 0,
          economy: lb > 0 ? safeDiv((Number(c?.bowling?.runsConceded) || 0) * 6, lb, 2) : 0,
        },
        formatSplits: byFormat,
      };
    });

    // Global leaderboards (top run scorers, highest strike rates min 30 balls, top wicket takers, best economy min 4 overs)
    const enrichedCareers = (careers as any[]).map((c) => {
      const p = players.find((pl) => pl._id.toString() === c.playerId?.toString());
      const runs = Number(c.batting?.runs) || 0;
      const balls = Number(c.batting?.balls) || 0;
      const inn = Number(c.batting?.innings) || Number(c.batting?.matches) || 0;
      const dism = Math.max(0, inn - (Number(c.batting?.notOuts) || 0));
      const lb = RatingService.oversToLegalBalls(Number(c.bowling?.overs) || 0);
      return {
        name: p?.fullName || p?.name || c.playerName || 'Player',
        matches: Number(c.batting?.matches) || 0,
        runs,
        balls,
        average: dism > 0 ? safeDiv(runs, dism, 2) : runs,
        strikeRate: balls > 0 ? safeDiv(runs * 100, balls, 2) : 0,
        wickets: Number(c.bowling?.wickets) || 0,
        legalBalls: lb,
        economy: lb > 0 ? safeDiv((Number(c.bowling?.runsConceded) || 0) * 6, lb, 2) : 0,
      };
    });

    const topRunScorers = [...enrichedCareers].sort((a, b) => b.runs - a.runs).slice(0, 6);
    const topStrikeRates = [...enrichedCareers]
      .filter((p) => p.balls >= 30)
      .sort((a, b) => b.strikeRate - a.strikeRate)
      .slice(0, 6);
    const topWicketTakers = [...enrichedCareers].sort((a, b) => b.wickets - a.wickets).slice(0, 6);
    const topEconomies = [...enrichedCareers]
      .filter((p) => p.legalBalls >= 24)
      .sort((a, b) => a.economy - b.economy)
      .slice(0, 6);

    const recentMatches = await Match.find(ownerFilter)
      .populate('teamA', 'name shortName')
      .populate('teamB', 'name shortName')
      .populate('venueId', 'name')
      .populate('tournamentId', 'name')
      .sort({ date: -1, createdAt: -1 })
      .limit(20)
      .lean();

    const tournaments = await Tournament.find(ownerFilter).sort({ startDate: -1 }).limit(5).lean();
    const tournamentIds = tournaments.map((t: any) => t._id);
    const standingsDocs = await PointsTable.find(
      tournamentIds.length > 0 ? { tournamentId: { $in: tournamentIds } } : {}
    )
      .populate('teamId', 'name shortName teamId')
      .populate('tournamentId', 'name')
      .sort({ points: -1, nrr: -1 })
      .lean();
    const teams = await Team.find(ownerFilter).select('name shortName stats').limit(15).lean();

    const knownLimitations: string[] = [];
    if (combinedText.includes('left-hand') || combinedText.includes('left hand') || combinedText.includes('pace') || combinedText.includes('spin')) {
      knownLimitations.push('Batter/bowler handedness and pace-vs-spin delivery logs are not stored in CricPro match scorecards.');
    }
    if (combinedText.includes('death') || combinedText.includes('powerplay') || combinedText.includes('finisher')) {
      knownLimitations.push('Over-phase batting splits (Powerplay / Death overs) are not recorded per delivery in existing scorecards; analysis uses overall strike rate, boundary rate, and not-outs.');
    }

    return {
      matchedPlayers: playerSummaries,
      leaderboards: {
        topRunScorers,
        topStrikeRatesMin30Balls: topStrikeRates,
        topWicketTakers,
        topEconomiesMin4Overs: topEconomies,
      },
      recentMatches: recentMatches.map((m: any) => ({
        date: m.date,
        format: m.format || normalizeMatchFormat(m),
        stage: m.stage || 'league',
        tournament: m.tournamentId?.name || null,
        teamA: getTeamDisplayName(m.teamA),
        teamB: getTeamDisplayName(m.teamB),
        teamAScore: m.teamAScore,
        teamBScore: m.teamBScore,
        venue: m.venueId?.name || 'Unknown',
        result: m.result || '',
      })),
      tournaments: tournaments.map((t: any) => ({ name: t.name, startDate: t.startDate, endDate: t.endDate })),
      tournamentPointsTables: (standingsDocs as any[]).map((row, idx) => ({
        rank: idx + 1,
        tournament: row.tournamentId?.name || 'Tournament',
        team: row.teamId?.name || 'Team',
        shortName: row.teamId?.shortName || '',
        played: row.played,
        won: row.won,
        lost: row.lost,
        tied: row.tied,
        points: row.points,
        nrr: row.nrr,
        isOfficialSnapshot: Boolean(row.isManualOverride),
      })),
      teams: teams.map((t: any) => ({ name: t.name, shortName: t.shortName, stats: t.stats })),
      meta: {
        verifiedRecordsCount:
          playerSummaries.length + topRunScorers.length + recentMatches.length + tournaments.length + standingsDocs.length,
        knownLimitations,
      },
    };
  }

  private buildDeterministicFallback(
    question: string,
    ctx: any,
    note: string
  ): AnalystStructuredResponse {
    const matched = ctx.matchedPlayers || [];
    const qLower = question.toLowerCase();

    if (matched.length >= 2) {
      const [p1, p2] = matched;
      return {
        answer:
          `${p1.name} (${p1.career.runs} runs, Avg ${p1.career.average}, SR ${p1.career.strikeRate}, ${p1.career.wickets} wkts) vs ` +
          `${p2.name} (${p2.career.runs} runs, Avg ${p2.career.average}, SR ${p2.career.strikeRate}, ${p2.career.wickets} wkts) based on verified CricPro match records.\n\nNote: ${note}`,
        engine: 'database-deterministic',
        verifiedFactsCount: ctx.meta.verifiedRecordsCount,
        dataLimitations: ctx.meta.knownLimitations,
        comparisonTable: {
          title: `${p1.name} vs ${p2.name} (Verified Career Stats)`,
          headers: ['Metric', p1.name, p2.name],
          rows: [
            ['Matches', String(p1.career.matches), String(p2.career.matches)],
            ['Runs', String(p1.career.runs), String(p2.career.runs)],
            ['Average', String(p1.career.average), String(p2.career.average)],
            ['Strike Rate', String(p1.career.strikeRate), String(p2.career.strikeRate)],
            ['Wickets', String(p1.career.wickets), String(p2.career.wickets)],
          ],
        },
        chartData: {
          title: 'Strike Rate Comparison',
          unit: 'SR',
          items: [
            { label: p1.name, value: p1.career.strikeRate },
            { label: p2.name, value: p2.career.strikeRate },
          ],
        },
        followUpSuggestions: [
          `Compare ${p1.name} and ${p2.name} in T20 matches`,
          'Who has the highest strike rate overall?',
          'Summarize recent matches',
        ],
      };
    }

    const useStandings =
      (qLower.includes('point') ||
        qLower.includes('table') ||
        qLower.includes('standing') ||
        qLower.includes('nrr') ||
        qLower.includes('qualify') ||
        qLower.includes('top 4') ||
        qLower.includes('playoff')) &&
      Array.isArray(ctx.tournamentPointsTables) &&
      ctx.tournamentPointsTables.length > 0;

    if (useStandings) {
      const rows = ctx.tournamentPointsTables.slice(0, 10);
      const lines = rows.map(
        (r: any, idx: number) =>
          `${idx + 1}. ${r.shortName || r.team}: ${r.played}M | ${r.won}W-${r.lost}L-${r.tied}T | ${r.points} pts | NRR ${Number(r.nrr) >= 0 ? '+' : ''}${Number(r.nrr).toFixed(3)}`
      );
      return {
        answer: `Verified ${rows[0]?.tournament || 'Tournament'} Points Table from MongoDB:\n${lines.join('\n')}\n\nNote: ${note}`,
        engine: 'database-deterministic',
        verifiedFactsCount: ctx.meta.verifiedRecordsCount,
        dataLimitations: ctx.meta.knownLimitations,
        comparisonTable: {
          title: `${rows[0]?.tournament || 'Tournament'} Standings`,
          headers: ['Team', 'M / W-L', 'Pts (NRR)'],
          rows: rows.map((r: any) => [
            r.shortName || r.team,
            `${r.played} (${r.won}-${r.lost})`,
            `${r.points} (${Number(r.nrr) >= 0 ? '+' : ''}${Number(r.nrr).toFixed(3)})`,
          ]),
        },
        chartData: {
          title: 'Tournament Points',
          unit: 'pts',
          items: rows.slice(0, 6).map((r: any) => ({
            label: r.shortName || r.team,
            value: Number(r.points) || 0,
          })),
        },
        followUpSuggestions: [
          'Compare top two teams in the points table',
          'Which teams qualified for top 4 playoffs?',
          'Who leads the tournament run scorers?',
        ],
      };
    }

    const useSr = qLower.includes('strike rate') || qLower.includes('finisher');
    const useBowl = qLower.includes('bowl') || qLower.includes('wicket') || qLower.includes('econ');
    const list = useBowl
      ? ctx.leaderboards.topWicketTakers
      : useSr
        ? ctx.leaderboards.topStrikeRatesMin30Balls
        : ctx.leaderboards.topRunScorers;

    const summaryLines = list
      .slice(0, 5)
      .map((p: any, i: number) =>
        useBowl
          ? `${i + 1}. ${p.name}: ${p.wickets} wkts (Econ ${p.economy}, ${p.matches} matches)`
          : `${i + 1}. ${p.name}: ${p.runs} runs (Avg ${p.average}, SR ${p.strikeRate})`
      );

    return {
      answer:
        summaryLines.length > 0
          ? `Top verified CricPro performers for your query:\n${summaryLines.join('\n')}\n\nNote: ${note}`
          : `No matching player or match statistics were found in your CricPro database yet. Upload a scorecard to unlock grounded AI analytics.`,
      engine: 'database-deterministic',
      verifiedFactsCount: ctx.meta.verifiedRecordsCount,
      dataLimitations: ctx.meta.knownLimitations,
      comparisonTable:
        summaryLines.length > 0
          ? {
              title: useBowl ? 'Verified Bowling Leaders' : 'Verified Batting Leaders',
              headers: ['Player', useBowl ? 'Wickets' : 'Runs', useBowl ? 'Economy' : 'Strike Rate'],
              rows: list.slice(0, 5).map((p: any) => [
                p.name,
                String(useBowl ? p.wickets : p.runs),
                String(useBowl ? p.economy : p.strikeRate),
              ]),
            }
          : null,
      chartData:
        list.length > 0
          ? {
              title: useBowl ? 'Wickets Taken' : useSr ? 'Strike Rate' : 'Total Runs',
              unit: useBowl ? 'wkts' : useSr ? 'SR' : 'runs',
              items: list.slice(0, 5).map((p: any) => ({
                label: p.name.split(' ').slice(-1)[0],
                value: useBowl ? p.wickets : useSr ? p.strikeRate : p.runs,
              })),
            }
          : null,
      followUpSuggestions: [
        'Who has the best strike rate overall?',
        'Who are the top wicket takers?',
        'Show recent match results',
      ],
    };
  }
}

export default new AiAnalystService();
