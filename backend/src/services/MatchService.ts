import { Types } from 'mongoose';
import { MatchRepository } from '../repositories/MatchRepository';
import { PlayerMatchStatsRepository } from '../repositories/PlayerMatchStatsRepository';
import { TeamRepository } from '../repositories/TeamRepository';
import { VenueRepository } from '../repositories/VenueRepository';
import { PlayerRepository } from '../repositories/PlayerRepository';
import { PlayerMatchingService } from './PlayerMatchingService';
import { TeamMatchingService } from './TeamMatchingService';
import { StatsService } from './StatsService';
import { IMatch } from '../types';
import { isKnownForeignPlayer } from '../utils/foreignPlayerGuard';
import { cacheManager } from '../utils/cacheManager';
import { NameMappingService } from './NameMappingService';

interface BattingItem {
  name: string;
  runs: number | string;
  balls: number | string;
  fours?: number | string;
  sixes?: number | string;
  outStatus?: string;
  dismissalStatus?: string;
  dismissalText?: string;
  dismissalType?: string;
  bowler?: string | null;
  fielder?: string | null;
  fastestFiftyBalls?: number | string | null;
  fastestHundredBalls?: number | string | null;
}

interface BowlingItem {
  name: string;
  overs: number | string;
  maidens?: number | string;
  runs?: number | string;
  runsConceded?: number | string;
  wickets?: number | string;
  wides?: number | string;
  noBalls?: number | string;
  fiveWickets?: number | string;
  hattricks?: number | string;
}

interface ExtrasItem {
  wides?: number;
  noBalls?: number;
  byes?: number;
  legByes?: number;
  penalty?: number;
  total?: number;
}

export class MatchService {
  private matchRepository: MatchRepository;
  private playerMatchStatsRepository: PlayerMatchStatsRepository;
  private teamRepository: TeamRepository;
  private venueRepository: VenueRepository;
  private playerMatchingService: PlayerMatchingService;
  private teamMatchingService: TeamMatchingService;
  private statsService: StatsService;
  private nameMappingService: NameMappingService;

  constructor() {
    this.matchRepository = new MatchRepository();
    this.playerMatchStatsRepository = new PlayerMatchStatsRepository();
    this.teamRepository = new TeamRepository();
    this.venueRepository = new VenueRepository();
    this.playerMatchingService = new PlayerMatchingService();
    this.teamMatchingService = new TeamMatchingService();
    this.statsService = new StatsService();
    this.nameMappingService = new NameMappingService();
  }

  private isIplTeam(teamDoc: any): boolean {
    if (!teamDoc) return false;
    const teamId = (teamDoc.teamId || '').toUpperCase();
    return teamId.startsWith('IPL_') || teamDoc.league?.toLowerCase() === 'ipl';
  }

  private addOvers(o1: number, o2: number): number {
    const balls1 = Math.floor(o1) * 6 + Math.round((o1 % 1) * 10);
    const balls2 = Math.floor(o2) * 6 + Math.round((o2 % 1) * 10);
    const totalBalls = balls1 + balls2;
    return Math.floor(totalBalls / 6) + (totalBalls % 6) / 10;
  }

  /**
   * Determine if a team represents India (or an Indian franchise like IPL)
   * to strictly prevent foreign/opponent players from being added to stats.
   */
  private isIndianOrEligibleTeam(teamDoc: any, isTournamentMatch: boolean = false): boolean {
    if (!teamDoc) return false;
    const teamId = (teamDoc.teamId || '').toUpperCase();
    const name = (teamDoc.name || '').toLowerCase();
    const shortName = (teamDoc.shortName || '').toLowerCase();

    // 1. Team India
    if (teamId === 'INT_IND' || name.includes('india') || shortName === 'ind') {
      return true;
    }

    // 2. IPL Franchise teams (CSK, MI, RCB, KKR, DC, GT, RR, SRH, LSG, PBKS)
    if (teamId.startsWith('IPL_') || teamDoc.league?.toLowerCase() === 'ipl') {
      return true;
    }

    // 3. Exclude foreign international teams
    const foreignInternationalCodes = [
      'INT_AUS', 'INT_ENG', 'INT_RSA', 'INT_NZL', 'INT_PAK',
      'INT_SRI', 'INT_WI', 'INT_AFG', 'INT_BAN', 'INT_ZIM', 'INT_IRE'
    ];
    if (foreignInternationalCodes.includes(teamId)) {
      return false;
    }

    const foreignCountryNames = [
      'australia', 'england', 'south africa', 'new zealand', 'pakistan',
      'sri lanka', 'west indies', 'afghanistan', 'bangladesh', 'zimbabwe',
      'ireland', 'oman', 'hong kong', 'hongkong', 'scotland', 'netherlands',
      'nepal', 'namibia', 'usa', 'canada', 'uae'
    ];
    if (foreignCountryNames.some(c => name.includes(c))) {
      return false;
    }

    // Allow custom / club teams when playing in a tracked tournament
    if (isTournamentMatch) {
      return true;
    }

    // Default to false for unknown non-Indian teams outside tournaments
    return false;
  }

  public async checkDuplicateMatch(payload: {
    date?: string;
    teamAName: string;
    teamBName: string;
    userId?: any;
  }): Promise<{ isDuplicate: boolean; match: IMatch | null }> {
    const { date, teamAName, teamBName, userId } = payload;
    const teamA = await this.teamMatchingService.findMatchingTeam(teamAName, undefined, userId);
    const teamB = await this.teamMatchingService.findMatchingTeam(teamBName, undefined, userId);

    if (!teamA || !teamB) {
      return { isDuplicate: false, match: null };
    }

    const query: any = {
      $or: [
        { teamA: teamA._id, teamB: teamB._id },
        { teamA: teamB._id, teamB: teamA._id }
      ]
    };

    if (userId) {
      query.createdBy = userId;
    }

    if (date) {
      const matchDate = new Date(date);
      if (!isNaN(matchDate.getTime())) {
        const startOfDay = new Date(matchDate);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(matchDate);
        endOfDay.setHours(23, 59, 59, 999);
        query.date = { $gte: startOfDay, $lte: endOfDay };
      }
    }

    const duplicate = await this.matchRepository.findOne(query, ['teamA', 'teamB', 'venueId']);

    return {
      isDuplicate: !!duplicate,
      match: duplicate
    };
  }

  /**
   * Parse fielder and dismissal info from dismissal text or dismissal type
   */
  private extractFieldingContribution(batItem: BattingItem): {
    fielderName: string | null;
    isCatch: boolean;
    isStumping: boolean;
    isRunOut: boolean;
  } {
    const text = (batItem.dismissalText || batItem.outStatus || '').trim();
    const type = (batItem.dismissalType || '').toLowerCase();
    let fielderName = batItem.fielder ? batItem.fielder.trim() : null;
    let isCatch = false;
    let isStumping = false;
    let isRunOut = false;

    if (type === 'caught' || type === 'catch') {
      isCatch = true;
    } else if (type === 'stumped' || type === 'stumping') {
      isStumping = true;
    } else if (type === 'run_out' || type === 'run out') {
      isRunOut = true;
    }

    // 1. Caught & bowled: "c & b Bowler" or "c&b Bowler" or "caught and bowled Bowler"
    const caughtAndBowledRegex = /\b(?:c\s*&\s*b|caught\s+and\s+bowled)\s+(.+)/i;
    // 2. Caught by fielder/keeper: "c Fielder b Bowler" or "caught Fielder b Bowler" or "c Fielder"
    const catchRegex = /\b(?:c|caught)\s+(.+?)(?:\s+b\s+(.+)|$)/i;
    // 3. Stumped: "st Keeper b Bowler" or "stumped Keeper b Bowler"
    const stumpedRegex = /\b(?:st|stumped)\s+(.+?)(?:\s+b\s+(.+)|$)/i;
    // 4. Run out: "run out (Fielder)" or "run out by Fielder"
    const runOutRegex = /\brun\s+out(?:\s*\(([^)]+)\)|\s+by\s+([A-Za-z\s.'-]+))?/i;

    if (caughtAndBowledRegex.test(text)) {
      isCatch = true;
      if (!fielderName) {
        const match = text.match(caughtAndBowledRegex);
        if (match && match[1]) fielderName = match[1].trim();
        else if (batItem.bowler) fielderName = batItem.bowler.trim();
      }
    } else if (catchRegex.test(text)) {
      isCatch = true;
      if (!fielderName) {
        const match = text.match(catchRegex);
        if (match && match[1]) {
          fielderName = match[1].trim();
        }
      }
    } else if (stumpedRegex.test(text)) {
      isStumping = true;
      if (!fielderName) {
        const match = text.match(stumpedRegex);
        if (match && match[1]) fielderName = match[1].trim();
      }
    } else if (runOutRegex.test(text)) {
      isRunOut = true;
      if (!fielderName) {
        const match = text.match(runOutRegex);
        if (match && (match[1] || match[2])) fielderName = (match[1] || match[2]).trim();
      }
    }

    // Clean up fielderName if it starts with "sub (" e.g. "sub (A Patel)" -> "A Patel"
    if (fielderName) {
      const subMatch = fielderName.match(/\bsub\s*\(([^)]+)\)/i);
      if (subMatch && subMatch[1]) {
        fielderName = subMatch[1].trim();
      } else if (fielderName.toLowerCase() === 'sub' || fielderName.toLowerCase() === 'substitute') {
        fielderName = null; // Unattributed substitute fielder
      }
    }

    return { fielderName, isCatch, isStumping, isRunOut };
  }

  /**
   * Intelligently resolves a raw fielder name (e.g. "S Gill", "s gill", "Gill", "Bumrah")
   * against the Indian players active in playerStatsMap.
   */
  private resolveFielderInMap(
    rawFielderName: string,
    playerStatsMap: Map<string, any>
  ): any | null {
    if (!rawFielderName) return null;
    const clean = rawFielderName.toLowerCase().trim().replace(/\./g, '');
    if (!clean || clean === 'sub' || clean === 'substitute') return null;

    // 1. Direct key match
    if (playerStatsMap.has(clean)) return playerStatsMap.get(clean);

    // 2. Direct name match on entry
    for (const entry of playerStatsMap.values()) {
      if (entry.name.toLowerCase().trim().replace(/\./g, '') === clean) {
        return entry;
      }
    }

    // 3. Abbreviation match (e.g. "s gill" -> "shubman gill", "j bumrah" -> "jasprit bumrah")
    for (const entry of playerStatsMap.values()) {
      const entryClean = entry.name.toLowerCase().trim().replace(/\./g, '');
      const cleanTokens = clean.split(/\s+/);
      const entryTokens = entryClean.split(/\s+/);

      if (cleanTokens.length >= 2 && entryTokens.length >= 2) {
        const cleanLast = cleanTokens[cleanTokens.length - 1];
        const entryLast = entryTokens[entryTokens.length - 1];
        if (cleanLast === entryLast && entryTokens[0].startsWith(cleanTokens[0])) {
          return entry;
        }
        if (cleanLast === entryLast && cleanTokens[0].startsWith(entryTokens[0])) {
          return entry;
        }
      }

      // E.g. "vk" -> "virat kohli"
      if (cleanTokens.length === 1 && cleanTokens[0].length === 2 && entryTokens.length === 2) {
        const initials = entryTokens.map((t: string) => t[0]).join('');
        if (cleanTokens[0] === initials) return entry;
      }
    }

    // 4. Last name matching (e.g. "gill" -> "shubman gill", "bumrah" -> "jasprit bumrah")
    const cleanTokens = clean.split(/\s+/);
    const targetLast = cleanTokens[cleanTokens.length - 1];
    const lastNameCandidates: any[] = [];
    for (const entry of playerStatsMap.values()) {
      const eTokens = entry.name.toLowerCase().trim().replace(/\./g, '').split(/\s+/);
      if (eTokens[eTokens.length - 1] === targetLast) {
        lastNameCandidates.push({ entry, eTokens });
      }
    }
    if (lastNameCandidates.length === 1) {
      return lastNameCandidates[0].entry;
    }
    if (lastNameCandidates.length > 1 && cleanTokens.length > 1) {
      const firstInitial = cleanTokens[0][0];
      const match = lastNameCandidates.find((c: any) => c.eTokens[0].startsWith(firstInitial));
      if (match) return match.entry;
    }

    // 5. Partial token match / contains match
    for (const entry of playerStatsMap.values()) {
      const entryLower = entry.name.toLowerCase().trim();
      if (entryLower.includes(clean) || clean.includes(entryLower)) {
        return entry;
      }
      if (clean.length >= 4 && entryLower.includes(clean.slice(0, 4))) {
        return entry;
      }
    }

    return null;
  }

  public async saveMatch(rawPayload: any): Promise<IMatch> {
    try {
      const userId = rawPayload.userId || rawPayload.createdBy;
      const mapped = await this.nameMappingService.applyMappingsToPayload(rawPayload, userId);
      const payload = mapped.payload;
      const matchInfo = payload.matchInfo || payload.match || {};
      const {
        date,
        teamName,
        teamA: rawTeamA,
        opponentTeam,
        teamB: rawTeamB,
        venueName,
        venue: rawVenue,
        tournamentId,
        overs,
        result,
        mvp: rawMvp,
        ocrConfidence,
        stage: rawStageInput
      } = matchInfo;

      const ALLOWED_STAGES = ['league', 'qualifier1', 'eliminator', 'qualifier2', 'final'] as const;
      const normalizedStageInput = String(rawStageInput || payload.stage || '').toLowerCase().trim();
      const validatedStage = (ALLOWED_STAGES as readonly string[]).includes(normalizedStageInput)
        ? (normalizedStageInput as typeof ALLOWED_STAGES[number])
        : undefined;

      // 1. Resolve Venue
      const targetVenueName = (venueName || rawVenue || '').trim();
      let venue = null;
      if (targetVenueName) {
        venue = await this.venueRepository.findByName(targetVenueName, undefined, userId);
        if (!venue) {
          venue = await this.venueRepository.create({ name: targetVenueName, createdBy: userId });
        }
      }

      // 2. Resolve Teams using Team Master Database
      const team1Id = matchInfo.teamAId || matchInfo.team1Id || payload.teamAId || payload.team1Id;
      const team2Id = matchInfo.teamBId || matchInfo.team2Id || payload.teamBId || payload.team2Id;

      const finalTeamAName = (teamName || rawTeamA || '').trim();
      if (!finalTeamAName) {
        throw new Error('Team 1 (Team A) name is required');
      }
      const finalTeamBName = (opponentTeam || rawTeamB || 'Team 2').trim();

      const doesTeamMatchTypedName = async (teamDoc: any, typedName: string): Promise<boolean> => {
        if (!teamDoc || !typedName) return true;
        const cleanTyped = this.teamMatchingService.normalizeString(typedName);
        if (!cleanTyped || cleanTyped === 'team 2' || cleanTyped === 'team a') return true;
        const candidates = [
          teamDoc.name,
          teamDoc.officialName,
          teamDoc.displayName,
          teamDoc.shortName,
          teamDoc.abbreviation,
          teamDoc.teamId,
          ...(Array.isArray(teamDoc.aliases) ? teamDoc.aliases : []),
        ]
          .filter(Boolean)
          .map((s: string) => this.teamMatchingService.normalizeString(s));
        if (candidates.includes(cleanTyped)) return true;
        const resolvedByName = await this.teamMatchingService.resolveTeamMaster(typedName, undefined, undefined, userId);
        return Boolean(resolvedByName.team && resolvedByName.team._id.toString() === teamDoc._id.toString());
      };

      let teamA: any = null;
      let teamB: any = null;

      // Try finding by explicit ObjectId or permanent teamId, but reject stale IDs when user typed a different team name
      if (team1Id) {
        if (Types.ObjectId.isValid(team1Id)) {
          teamA = await this.teamRepository.findById(team1Id);
        }
        if (!teamA) {
          teamA = await this.teamRepository.findByTeamId(team1Id, undefined, userId);
        }
        if (teamA && !(await doesTeamMatchTypedName(teamA, finalTeamAName))) {
          teamA = null;
        }
      }

      if (team2Id) {
        if (Types.ObjectId.isValid(team2Id)) {
          teamB = await this.teamRepository.findById(team2Id);
        }
        if (!teamB) {
          teamB = await this.teamRepository.findByTeamId(team2Id, undefined, userId);
        }
        if (teamB && !(await doesTeamMatchTypedName(teamB, finalTeamBName))) {
          console.log(`[MatchService] Ignoring stale team2Id (${teamB.name}) because user specified '${finalTeamBName}'`);
          teamB = null;
        }
      }

      if (!teamA) {
        teamA = await this.teamMatchingService.findOrCreateTeam(finalTeamAName, undefined, userId);
      }

      if (!teamB) {
        teamB = await this.teamMatchingService.findOrCreateTeam(finalTeamBName, undefined, userId);
      }

      // 3. Normalize Innings & Scorecard Data
      let teamABatters: BattingItem[] = [];
      let teamBBowlers: BowlingItem[] = [];
      let teamBWaitersExtras: ExtrasItem = payload.extrasA || {};

      let teamBBatters: BattingItem[] = [];
      let teamABowlers: BowlingItem[] = [];
      let teamAWaitersExtras: ExtrasItem = payload.extrasB || {};

      if (Array.isArray(payload.innings) && payload.innings.length > 0) {
        // Innings 1: Team A bats, Team B bowls
        const inn1 = payload.innings[0];
        teamABatters = inn1.batters || [];
        teamBBowlers = inn1.bowlers || [];
        teamBWaitersExtras = inn1.extras || {};

        // Innings 2: Team B bats, Team A bowls (if available)
        if (payload.innings.length > 1) {
          const inn2 = payload.innings[1];
          teamBBatters = inn2.batters || [];
          teamABowlers = inn2.bowlers || [];
          teamAWaitersExtras = inn2.extras || {};
        }
      } else {
        // Team-keyed scorecard
        teamABatters = payload.teamABatting || payload.myTeamBatting || [];
        teamBBowlers = payload.teamBBowling || payload.myTeamBowling || [];
        teamBBatters = payload.teamBBatting || [];
        teamABowlers = payload.teamABowling || [];
      }

      // AUTO-ALIGNMENT CHECK: Ensure Indian batters align with the Indian team
      const isTeamAIndian = this.isIndianOrEligibleTeam(teamA);
      const isTeamBIndian = this.isIndianOrEligibleTeam(teamB);

      if (isTeamAIndian !== isTeamBIndian) {
        const playerRepo = new PlayerRepository();
        const dbIndianPlayers = await playerRepo.find({ nationalTeamId: 'INT_IND' });
        const indianNameSet = new Set(dbIndianPlayers.map(p => p.name.trim().toLowerCase()));

        const countIndianMatches = (batters: BattingItem[]) =>
          batters.filter(b => b.name && indianNameSet.has(b.name.trim().toLowerCase())).length;

        const teamAIndianCount = countIndianMatches(teamABatters);
        const teamBIndianCount = countIndianMatches(teamBBatters);

        if ((!isTeamAIndian && teamAIndianCount > teamBIndianCount) ||
            (!isTeamBIndian && teamBIndianCount > teamAIndianCount)) {
          console.log(`[MatchService] Inverted innings detected for Indian team! Auto-aligning batters, bowlers, and extras...`);
          const tempBatters = teamABatters;
          teamABatters = teamBBatters;
          teamBBatters = tempBatters;

          const tempBowlers = teamABowlers;
          teamABowlers = teamBBowlers;
          teamBBowlers = tempBowlers;

          const tempExtras = teamBWaitersExtras;
          teamBWaitersExtras = teamAWaitersExtras;
          teamAWaitersExtras = tempExtras;
        }
      }

      // Calculate Extras Totals
      const getExtrasTotal = (ext: ExtrasItem): number => {
        if (typeof ext.total === 'number') return ext.total;
        return (
          (Number(ext.wides) || 0) +
          (Number(ext.noBalls) || 0) +
          (Number(ext.byes) || 0) +
          (Number(ext.legByes) || 0) +
          (Number(ext.penalty) || 0)
        );
      };

      const extrasTotalA = getExtrasTotal(teamBWaitersExtras);
      const extrasTotalB = getExtrasTotal(teamAWaitersExtras);

      // Calculate Team A Score
      const calcTeamARuns = teamABatters.reduce((sum, b) => sum + (Number(b.runs) || 0), 0) + extrasTotalA;
      const calcTeamAWickets = teamABatters.filter(b => {
        const st = (b.dismissalStatus || b.outStatus || '').toLowerCase();
        return st && !['not out', 'not_out', 'dnb', 'did not bat', 'retired hurt'].includes(st);
      }).length;
      const calcTeamAOvers = teamBBowlers.reduce((sum, bw) => this.addOvers(sum, Number(bw.overs) || 0), 0);

      const teamAScoreData = matchInfo.teamAScore || {};
      const finalTeamAScore = {
        runs: Number(teamAScoreData.runs) || calcTeamARuns,
        wickets: Number(teamAScoreData.wickets) ?? calcTeamAWickets,
        overs: Number(teamAScoreData.overs) || calcTeamAOvers
      };

      // Calculate Team B Score
      const calcTeamBRuns = teamBBatters.reduce((sum, b) => sum + (Number(b.runs) || 0), 0) + extrasTotalB;
      const calcTeamBWickets = teamBBatters.filter(b => {
        const st = (b.dismissalStatus || b.outStatus || '').toLowerCase();
        return st && !['not out', 'not_out', 'dnb', 'did not bat', 'retired hurt'].includes(st);
      }).length;
      const calcTeamBOvers = teamABowlers.reduce((sum, bw) => this.addOvers(sum, Number(bw.overs) || 0), 0);

      const teamBScoreData = matchInfo.teamBScore || {};
      const finalTeamBScore = {
        runs: Number(teamBScoreData.runs) || calcTeamBRuns,
        wickets: Number(teamBScoreData.wickets) ?? calcTeamBWickets,
        overs: Number(teamBScoreData.overs) || calcTeamBOvers
      };

      // 4. Resolve MVP player if present (only associate if it matches an existing player, do not create non-Indian players)
      let mvpPlayerId: Types.ObjectId | undefined = undefined;
      if (rawMvp && typeof rawMvp === 'string' && rawMvp.trim()) {
        const matchedMvp = await this.playerMatchingService.findMatchingPlayer(rawMvp.trim(), undefined, userId);
        if (matchedMvp) {
          mvpPlayerId = matchedMvp._id as Types.ObjectId;
        }
      }

      // 5. Match creation or update
      let match: any = null;
      const targetMatchId = payload.matchId || matchInfo.matchId || matchInfo._id;

      const validTournamentId =
        tournamentId && Types.ObjectId.isValid(String(tournamentId))
          ? new Types.ObjectId(String(tournamentId))
          : undefined;

      if (targetMatchId && Types.ObjectId.isValid(targetMatchId)) {
        // Explicit update of an existing match
        match = await this.matchRepository.findById(targetMatchId);
        if (match) {
          console.log(`[MatchService] Explicitly updating existing match ${match._id}...`);
          match.teamAScore = finalTeamAScore;
          match.teamBScore = finalTeamBScore;
          match.overs = Number(overs) || match.overs || 20;
          if (result) match.result = result;
          if (venue) match.venueId = venue._id;
          if (mvpPlayerId) match.mvp = mvpPlayerId;
          if (ocrConfidence) match.ocrConfidence = Number(ocrConfidence);
          if (payload.format) match.format = payload.format;
          if (validTournamentId) match.tournamentId = validTournamentId;
          if (validatedStage) match.stage = validatedStage;
          if (userId && !match.createdBy) match.createdBy = userId;
          if (matchInfo.toss && (matchInfo.toss.winner || matchInfo.toss.decision)) {
            match.toss = matchInfo.toss;
          }
          if (matchInfo.pitchType) {
            match.pitchType = matchInfo.pitchType;
          }
          if (matchInfo.status) {
            match.status = matchInfo.status;
          }
          if (Array.isArray(payload.innings) && payload.innings.length > 0) {
            match.inningsMeta = payload.innings.map((inn: any, idx: number) => ({
              inningsNumber: inn.inningsNumber || idx + 1,
              battingTeamName: inn.battingTeam || '',
              extrasTotal: getExtrasTotal(inn.extras || {}),
              oversProgression: Array.isArray(inn.oversProgression) ? inn.oversProgression : undefined,
              fallOfWickets: Array.isArray(inn.fallOfWickets) ? inn.fallOfWickets : undefined,
              phaseBreakdown: inn.phaseBreakdown || undefined,
            }));
          }
          await match.save();

          // Delete old playerMatchStats for this match before re-inserting
          await this.playerMatchStatsRepository.deleteMany({ matchId: match._id });
        }
      }

      // If not an explicit update by matchId, check for duplicates before creating
      if (!match) {
        // Prevent duplicate match creation (same teams, same date, identical scores for this user)
        const matchDate = date ? new Date(date) : new Date();
        const startOfDay = new Date(matchDate);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(matchDate);
        endOfDay.setHours(23, 59, 59, 999);

        const dupQuery: any = {
          date: { $gte: startOfDay, $lte: endOfDay },
          $or: [
            { teamA: teamA._id, teamB: teamB._id },
            { teamA: teamB._id, teamB: teamA._id }
          ],
          'teamAScore.runs': finalTeamAScore.runs,
          'teamBScore.runs': finalTeamBScore.runs,
        };
        if (userId) {
          dupQuery.createdBy = new Types.ObjectId(userId);
        }

        const existingDuplicate = await this.matchRepository.findOne(dupQuery, ['teamA', 'teamB', 'venueId']);
        if (existingDuplicate) {
          console.log(`[MatchService] Duplicate match detected: Match ${existingDuplicate._id} already exists between ${teamA.name} and ${teamB.name} with score ${finalTeamAScore.runs} vs ${finalTeamBScore.runs}. Re-using existing match.`);
          return existingDuplicate;
        }

        console.log(`[MatchService] Creating brand new match record between ${teamA.name} and ${teamB.name}...`);
        match = await this.matchRepository.create({
          tournamentId: validTournamentId,
          venueId: venue ? venue._id : undefined,
          date: date ? new Date(date) : new Date(),
          overs: Number(overs) || 20,
          format: payload.format || (Number(overs) <= 20 ? 'T20' : Number(overs) <= 50 ? 'ODI' : 'Test'),
          stage: validatedStage || 'league',
          teamA: teamA._id,
          teamB: teamB._id,
          teamAScore: finalTeamAScore,
          teamBScore: finalTeamBScore,
          result: result || undefined,
          mvp: mvpPlayerId,
          scorecardUrl: payload.scorecardUrl || undefined,
          ocrConfidence: Number(ocrConfidence) || 1.0,
          status: matchInfo.status || 'completed',
          toss: matchInfo.toss && (matchInfo.toss.winner || matchInfo.toss.decision) ? matchInfo.toss : undefined,
          pitchType: matchInfo.pitchType || 'unknown',
          inningsMeta: Array.isArray(payload.innings) && payload.innings.length > 0
            ? payload.innings.map((inn: any, idx: number) => ({
                inningsNumber: inn.inningsNumber || idx + 1,
                battingTeamName: inn.battingTeam || '',
                extrasTotal: getExtrasTotal(inn.extras || {}),
                oversProgression: Array.isArray(inn.oversProgression) ? inn.oversProgression : undefined,
                fallOfWickets: Array.isArray(inn.fallOfWickets) ? inn.fallOfWickets : undefined,
                phaseBreakdown: inn.phaseBreakdown || undefined,
              }))
            : undefined,
          createdBy: userId ? new Types.ObjectId(userId) : undefined
        });
      }

      const affectedPlayerIds: Types.ObjectId[] = [];

      // Collect fielding stats from dismissals
      // Team A dismissals -> Team B fielders
      const teamBFieldingEvents: { [name: string]: { catches: number; stumpings: number; runOuts: number } } = {};
      teamABatters.forEach(b => {
        const f = this.extractFieldingContribution(b);
        if (f.fielderName) {
          const key = f.fielderName.toLowerCase();
          teamBFieldingEvents[key] = teamBFieldingEvents[key] || { catches: 0, stumpings: 0, runOuts: 0 };
          if (f.isCatch) teamBFieldingEvents[key].catches++;
          if (f.isStumping) teamBFieldingEvents[key].stumpings++;
          if (f.isRunOut) teamBFieldingEvents[key].runOuts++;
        }
      });

      // Team B dismissals -> Team A fielders
      const teamAFieldingEvents: { [name: string]: { catches: number; stumpings: number; runOuts: number } } = {};
      teamBBatters.forEach(b => {
        const f = this.extractFieldingContribution(b);
        if (f.fielderName) {
          const key = f.fielderName.toLowerCase();
          teamAFieldingEvents[key] = teamAFieldingEvents[key] || { catches: 0, stumpings: 0, runOuts: 0 };
          if (f.isCatch) teamAFieldingEvents[key].catches++;
          if (f.isStumping) teamAFieldingEvents[key].stumpings++;
          if (f.isRunOut) teamAFieldingEvents[key].runOuts++;
        }
      });

      // Helper to process a team's players into consolidated PlayerMatchStats
      const processTeamPlayers = async (
        teamDoc: any,
        batters: BattingItem[],
        bowlers: BowlingItem[],
        fieldingMap: { [name: string]: { catches: number; stumpings: number; runOuts: number } }
      ) => {
        // STRICT GUARD: Only track players for Team India, IPL franchises, or custom tournament teams.
        // Foreign national teams (Australia, Pakistan, England, etc.) must NEVER create Team India players!
        const hasTournament = Boolean(validTournamentId);
        if (!this.isIndianOrEligibleTeam(teamDoc, hasTournament)) {
          console.log(`[MatchService] Skipping player creation and stats calculation for opponent/non-Indian team: ${teamDoc?.name || 'Unknown'}`);
          return;
        }

        const isIplOrClubSquad = this.isIplTeam(teamDoc) || (hasTournament && teamDoc?.teamId !== 'INT_IND');

        const playerStatsMap = new Map<string, {
          name: string;
          batting: any;
          bowling: any;
          fielding: any;
        }>();

        // 1. Batting
        for (const bat of batters) {
          if (!bat.name || !bat.name.trim()) continue;
          if (!isIplOrClubSquad && isKnownForeignPlayer(bat.name)) {
            console.log(`[MatchService] Skipping foreign player from batting: ${bat.name}`);
            continue;
          }
          const key = bat.name.trim().toLowerCase();
          const outStatus = (bat.dismissalStatus || bat.outStatus || 'out').trim();
          const isDnb = ['dnb', 'did not bat'].includes(outStatus.toLowerCase());

          const runs = Number(bat.runs) || 0;
          const balls = Number(bat.balls) || 0;

          let f50 = bat.fastestFiftyBalls ? Number(bat.fastestFiftyBalls) : null;
          if (!f50 || f50 <= 0) f50 = null;

          let f100 = bat.fastestHundredBalls ? Number(bat.fastestHundredBalls) : null;
          if (!f100 || f100 <= 0) f100 = null;

          // Auto-correct swapped milestone balls (a batter always reaches 50 before 100)
          if (runs >= 100 && f50 && f100 && f50 > f100) {
            [f50, f100] = [f100, f50];
          }

          playerStatsMap.set(key, {
            name: bat.name.trim(),
            batting: {
              didNotBat: isDnb,
              runs,
              balls,
              fours: Number(bat.fours) || 0,
              sixes: Number(bat.sixes) || 0,
              outStatus: isDnb ? 'DNB' : outStatus,
              fastestFiftyBalls: f50,
              fastestHundredBalls: f100
            },
            bowling: {
              didNotBowl: true,
              overs: 0,
              maidens: 0,
              runsConceded: 0,
              wickets: 0
            },
            fielding: { catches: 0, stumpings: 0, runOuts: 0 }
          });
        }

        // 2. Bowling
        for (const bowl of bowlers) {
          if (!bowl.name || !bowl.name.trim()) continue;
          if (!isIplOrClubSquad && isKnownForeignPlayer(bowl.name)) {
            console.log(`[MatchService] Skipping foreign player from bowling: ${bowl.name}`);
            continue;
          }
          const key = bowl.name.trim().toLowerCase();
          const existing = playerStatsMap.get(key) || {
            name: bowl.name.trim(),
            batting: { didNotBat: true, runs: 0, balls: 0, fours: 0, sixes: 0, outStatus: 'DNB' },
            bowling: { didNotBowl: true, overs: 0, maidens: 0, runsConceded: 0, wickets: 0 },
            fielding: { catches: 0, stumpings: 0, runOuts: 0 }
          };

          const wkts = Number(bowl.wickets) || 0;
          let fiveW = Number(bowl.fiveWickets) || 0;
          if (fiveW <= 0 && wkts >= 5) {
            fiveW = 1;
          }
          const hattricks = Number(bowl.hattricks) || 0;

          existing.bowling = {
            didNotBowl: false,
            overs: Number(bowl.overs) || 0,
            maidens: Number(bowl.maidens) || 0,
            runsConceded: Number(bowl.runsConceded ?? bowl.runs) || 0,
            wickets: wkts,
            fiveWickets: fiveW,
            hattricks
          };

          playerStatsMap.set(key, existing);
        }

        // 3. Fielding (split joint run-out strings like "A Hervin / K Aariz" so combined garbage players are never created)
        for (const [rawFielderKey, fStats] of Object.entries(fieldingMap)) {
          const fielderParts = rawFielderKey
            .split(/[\/&,]+/)
            .map((part) => part.trim())
            .filter((part) => part && part.toLowerCase() !== 'sub' && part.toLowerCase() !== 'substitute');

          for (const fielderKey of (fielderParts.length > 0 ? fielderParts : [])) {
            const matchedEntry = this.resolveFielderInMap(fielderKey, playerStatsMap);
            if (matchedEntry) {
              matchedEntry.fielding.catches += fStats.catches;
              matchedEntry.fielding.stumpings += fStats.stumpings;
              matchedEntry.fielding.runOuts += fStats.runOuts;
            } else {
              // Check if player exists in database (e.g. Indian player like Ravindra Jadeja who didn't bat/bowl)
              const dbPlayer = await this.playerMatchingService.findMatchingPlayer(fielderKey, undefined, userId);
              const playerName = dbPlayer ? dbPlayer.name : fielderKey;
              const existingKey = playerName.toLowerCase().trim();

              if (playerStatsMap.has(existingKey)) {
                const existing = playerStatsMap.get(existingKey)!;
                existing.fielding.catches += fStats.catches;
                existing.fielding.stumpings += fStats.stumpings;
                existing.fielding.runOuts += fStats.runOuts;
              } else {
                playerStatsMap.set(existingKey, {
                  name: playerName,
                  batting: { didNotBat: true, runs: 0, balls: 0, fours: 0, sixes: 0, outStatus: 'DNB' },
                  bowling: { didNotBowl: true, overs: 0, maidens: 0, runsConceded: 0, wickets: 0 },
                  fielding: { catches: fStats.catches, stumpings: fStats.stumpings, runOuts: fStats.runOuts }
                });
              }
            }
          }
        }

        // Save each player to DB and create PlayerMatchStats
        for (const entry of playerStatsMap.values()) {
          if (!isIplOrClubSquad && isKnownForeignPlayer(entry.name)) {
            console.log(`[MatchService] Guard blocked foreign player from creation: ${entry.name}`);
            continue;
          }

          const player = await this.playerMatchingService.findOrCreatePlayer(entry.name, {
            country: isIplOrClubSquad ? '' : 'India',
            nationalTeamId: isIplOrClubSquad ? '' : 'INT_IND',
            iplTeamId: this.isIplTeam(teamDoc) ? (teamDoc.teamId || '') : '',
            allowForeign: isIplOrClubSquad,
          }, undefined, userId);
          affectedPlayerIds.push(player._id as Types.ObjectId);

          if (this.isIndianOrEligibleTeam(teamDoc, hasTournament)) {
            if (!teamDoc.players.some((id: any) => id.toString() === player._id.toString())) {
              teamDoc.players.push(player._id as Types.ObjectId);
            }
          }

          await this.playerMatchStatsRepository.create({
            matchId: match._id,
            playerId: player._id,
            playerName: player.name,
            teamId: teamDoc._id,
            batting: entry.batting,
            bowling: entry.bowling,
            fielding: entry.fielding
          });
        }
      };

      // Process Team A Players (Batters from teamABatters, Bowlers from teamABowlers, Fielders from teamAFieldingEvents)
      await processTeamPlayers(teamA, teamABatters, teamABowlers, teamAFieldingEvents);

      // Process Team B Players (Batters from teamBBatters, Bowlers from teamBBowlers, Fielders from teamBFieldingEvents)
      await processTeamPlayers(teamB, teamBBatters, teamBBowlers, teamBFieldingEvents);

      await teamA.save();
      await teamB.save();

      // Recalculate Career Statistics for all unique affected players
      const uniquePlayers = Array.from(new Set(affectedPlayerIds.map(id => id.toString()))).map(id => new Types.ObjectId(id));
      for (const pId of uniquePlayers) {
        await this.statsService.recalculatePlayerCareer(pId);
      }

      // Recalculate Team Statistics for both teams
      await this.statsService.recalculateTeamStats(teamA._id as Types.ObjectId);
      await this.statsService.recalculateTeamStats(teamB._id as Types.ObjectId);

      // Recalculate Tournament Points Table if match is part of a tournament
      if (validTournamentId) {
        await this.statsService.recalculateTournamentPointsTable(validTournamentId);
      }

      // Invalidate all stats, rankings, leaderboard, and career caches
      cacheManager.invalidateAllStats();

      return match;
    } catch (error) {
      console.error('MatchService saveMatch error:', error);
      throw error;
    }
  }

  public async deleteMatch(matchId: string, userId?: any): Promise<{ deleted: boolean }> {
    const match = await this.matchRepository.findById(matchId);
    if (!match) {
      throw new Error('Match not found');
    }

    if (userId && match.createdBy && match.createdBy.toString() !== userId.toString()) {
      throw new Error('Not authorized to delete this match');
    }

    const statsDocs = await this.playerMatchStatsRepository.find({ matchId: match._id });
    const affectedPlayerIds = Array.from(
      new Set(statsDocs.map(s => s.playerId.toString()))
    ).map(id => new Types.ObjectId(id));

    await this.playerMatchStatsRepository.deleteMany({ matchId: match._id });
    await this.matchRepository.delete(match._id);

    for (const pId of affectedPlayerIds) {
      await this.statsService.recalculatePlayerCareer(pId);
    }

    if (match.teamA) {
      await this.statsService.recalculateTeamStats(match.teamA as Types.ObjectId);
    }
    if (match.teamB) {
      await this.statsService.recalculateTeamStats(match.teamB as Types.ObjectId);
    }
    if (match.tournamentId) {
      await this.statsService.recalculateTournamentPointsTable(match.tournamentId as Types.ObjectId);
    }

    cacheManager.invalidateAllStats();
    return { deleted: true };
  }

  public async assignMatchToTournament(
    matchId: string,
    tournamentId?: string | null,
    userId?: any
  ): Promise<IMatch> {
    const match = await this.matchRepository.findById(matchId);
    if (!match) {
      throw new Error('Match not found');
    }

    if (userId && match.createdBy && match.createdBy.toString() !== userId.toString()) {
      throw new Error('Not authorized to update this match');
    }

    const oldTournamentId = match.tournamentId ? new Types.ObjectId(match.tournamentId.toString()) : null;
    const newTournamentId =
      tournamentId && Types.ObjectId.isValid(String(tournamentId))
        ? new Types.ObjectId(String(tournamentId))
        : undefined;

    if (newTournamentId) {
      match.tournamentId = newTournamentId;
    } else {
      match.tournamentId = undefined;
    }
    await match.save();

    if (oldTournamentId && (!newTournamentId || oldTournamentId.toString() !== newTournamentId.toString())) {
      await this.statsService.recalculateTournamentPointsTable(oldTournamentId);
    }
    if (newTournamentId) {
      await this.statsService.recalculateTournamentPointsTable(newTournamentId);
    }

    cacheManager.invalidateAllStats();
    return (await this.matchRepository.findById(matchId, ['teamA', 'teamB', 'venueId', 'mvp', 'tournamentId'])) as IMatch;
  }
}

export default MatchService;
