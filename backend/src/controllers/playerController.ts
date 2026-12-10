import { Request, Response } from 'express';
import { Types } from 'mongoose';
import { PlayerRepository } from '../repositories/PlayerRepository';
import { CareerStatsRepository } from '../repositories/CareerStatsRepository';
import { PlayerMatchStatsRepository } from '../repositories/PlayerMatchStatsRepository';
import { AiInsightsService } from '../services/AiInsightsService';
import { RatingService } from '../services/RatingService';
import { cacheManager } from '../utils/cacheManager';

const playerRepository = new PlayerRepository();
const careerStatsRepository = new CareerStatsRepository();
const playerMatchStatsRepository = new PlayerMatchStatsRepository();

export const getPlayers = async (req: Request, res: Response): Promise<void> => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 10;
  const search = req.query.search as string;
  const userId = (req as any).user?._id;

  try {
    const query: any = {};
    if (userId) {
      query.createdBy = userId;
    }
    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    const total = await playerRepository.count(query);
    const players = await playerRepository.find(query, {
      page,
      limit,
      sort: { name: 1 }
    });

    res.json({
      success: true,
      data: players,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createPlayer = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name } = req.body;
    const userId = (req as any).user?._id;
    if (!name) {
      res.status(400).json({ success: false, message: 'Player name is required' });
      return;
    }
    const escapedName = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const filter: any = { name: { $regex: `^${escapedName}$`, $options: 'i' } };
    if (userId) filter.createdBy = userId;
    const existing = await playerRepository.findOne(filter);
    if (existing) {
      res.status(400).json({ success: false, message: 'Player already exists' });
      return;
    }
    const player = await playerRepository.create({ name, createdBy: userId });
    cacheManager.invalidateAllStats();
    res.status(201).json({ success: true, data: player });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getPlayerCareer = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawId = req.params.id;
    if (!Types.ObjectId.isValid(rawId)) {
      res.status(400).json({ success: false, message: 'Invalid player ID' });
      return;
    }
    const userId = (req as any).user?._id;
    const cacheKey = `career_${rawId}_${userId || 'anon'}`;
    const cached = cacheManager.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    let playerId = new Types.ObjectId(rawId);
    let player = await playerRepository.findById(playerId);

    // Fallback: If id is a CareerStats document ID rather than Player ID
    if (!player) {
      const careerDoc = await careerStatsRepository.findById(playerId);
      if (careerDoc && careerDoc.playerId) {
        player = await playerRepository.findById(careerDoc.playerId);
        if (player) {
          playerId = careerDoc.playerId as Types.ObjectId;
        }
      }
    }

    if (!player) {
      res.status(404).json({ success: false, message: 'Player not found' });
      return;
    }

    let career = await careerStatsRepository.findOne({ playerId });
    if (!career) {
      career = await careerStatsRepository.create({ playerId, playerName: player.name });
    }

    const { PlayerMatchStats } = await import('../models/PlayerMatchStats');
    const battingInningsCount = await PlayerMatchStats.countDocuments({
      playerId,
      'batting.didNotBat': { $ne: true }
    });
    const bowlingInningsCount = await PlayerMatchStats.countDocuments({
      playerId,
      'bowling.didNotBowl': { $ne: true }
    });

    const careerObj: any = career.toObject ? career.toObject() : { ...career };
    careerObj.batting = {
      ...careerObj.batting,
      innings: careerObj.batting?.innings ? careerObj.batting.innings : battingInningsCount
    };
    careerObj.bowling = {
      ...careerObj.bowling,
      innings: careerObj.bowling?.innings ? careerObj.bowling.innings : bowlingInningsCount
    };

    // Ensure bestBowling is accurate from match history if 0/0 or missing
    if (!careerObj.bowling?.bestBowling || (careerObj.bowling.bestBowling.wickets === 0 && careerObj.bowling.bestBowling.runs === 0)) {
      const bestSpell = await PlayerMatchStats.findOne({
        playerId,
        'bowling.wickets': { $gt: 0 }
      }).sort({ 'bowling.wickets': -1, 'bowling.runsConceded': 1 }).lean();
      if (bestSpell) {
        careerObj.bowling.bestBowling = {
          wickets: bestSpell.bowling?.wickets || 0,
          runs: bestSpell.bowling?.runsConceded || 0
        };
      }
    }

    const insights = AiInsightsService.generatePlayerInsights(careerObj);

    // Calculate and persist ICC Ranking Reign Stats (Days at #1 and Top 3)
    try {
      const userId = (req as any).user?._id;
      const ratingService = new RatingService();
      const reignStats = await ratingService.getPlayerReignStats(playerId, userId);
      if (reignStats) {
        careerObj.rankingStats = {
          daysAtNo1: reignStats.daysAtNo1,
          daysInTop3: reignStats.daysInTop3,
          longestReignDays: reignStats.longestReignDays,
          isCurrentlyNo1: reignStats.isCurrentlyNo1,
          currentNo1Categories: reignStats.currentNo1Categories,
          breakdown: reignStats.breakdown,
        };
        career.rankingStats = careerObj.rankingStats;
        await career.save();
      }
    } catch (reignErr) {
      console.warn('Could not calculate player ranking reign stats:', reignErr);
    }

    const responsePayload = {
      success: true,
      data: {
        player,
        career: careerObj,
        insights
      }
    };
    cacheManager.set(cacheKey, responsePayload, 5 * 60 * 1000);
    res.json(responsePayload);
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getPlayerHistory = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawId = req.params.id;
    if (!Types.ObjectId.isValid(rawId)) {
      res.status(400).json({ success: false, message: 'Invalid player ID' });
      return;
    }
    const userId = (req as any).user?._id;
    const cacheKey = `history_${rawId}_${userId || 'anon'}`;
    const cached = cacheManager.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    let playerId = new Types.ObjectId(rawId);

    // Fallback: If id is a CareerStats document ID rather than Player ID
    const directPlayer = await playerRepository.findById(playerId);
    if (!directPlayer) {
      const careerDoc = await careerStatsRepository.findById(playerId);
      if (careerDoc && careerDoc.playerId) {
        playerId = careerDoc.playerId as Types.ObjectId;
      }
    }

    const statsList = await playerMatchStatsRepository.find(
      { playerId },
      {
        populate: [
          {
            path: 'matchId',
            populate: [
              { path: 'teamA', select: 'name shortName logo flag teamId' },
              { path: 'teamB', select: 'name shortName logo flag teamId' },
              { path: 'mvp', select: 'name' }
            ]
          },
          { path: 'teamId', select: 'name shortName logo flag teamId' }
        ],
        sort: { createdAt: -1 }
      }
    );

    const history = statsList.map((stats: any) => {
      const match = stats.matchId;
      if (!match) return null;

      const playerTeam = stats.teamId;
      let opponentTeam: any = null;
      if (match.teamA && match.teamB) {
        if (playerTeam && match.teamA._id?.toString() === playerTeam._id?.toString()) {
          opponentTeam = match.teamB;
        } else if (playerTeam && match.teamB._id?.toString() === playerTeam._id?.toString()) {
          opponentTeam = match.teamA;
        } else if (match.teamA.name === playerTeam?.name) {
          opponentTeam = match.teamB;
        } else {
          opponentTeam = match.teamA;
        }
      }

      const batRuns = Number(stats.batting?.runs) || 0;
      const batBalls = Number(stats.batting?.balls) || 0;
      const batFours = Number(stats.batting?.fours) || 0;
      const batSixes = Number(stats.batting?.sixes) || 0;
      const outStatus = stats.batting?.outStatus || (stats.batting?.didNotBat ? 'dnb' : 'not_out');

      const batSR = batBalls > 0
        ? parseFloat(((batRuns / batBalls) * 100).toFixed(2))
        : 0;

      const oversNum = Number(stats.bowling?.overs) || 0;
      const runsConceded = Number(stats.bowling?.runsConceded) || 0;
      const wickets = Number(stats.bowling?.wickets) || 0;
      const maidens = Number(stats.bowling?.maidens) || 0;

      const bowlEcon = oversNum > 0
        ? parseFloat((runsConceded / oversNum).toFixed(2))
        : 0;

      const oversLimit = Number(match.overs) || 20;
      const format = oversLimit <= 10 ? 'T10' : oversLimit <= 20 ? 'T20' : oversLimit <= 50 ? 'ODI' : 'Custom';

      const isMvp = match.mvp
        ? (match.mvp._id?.toString() === playerId.toString() || match.mvp.name?.toLowerCase() === stats.playerName?.toLowerCase())
        : false;

      return {
        matchId: match._id,
        date: match.date || match.createdAt,
        format,
        matchOvers: match.overs,
        result: match.result || '',
        playerTeam: playerTeam ? {
          name: playerTeam.name,
          shortName: playerTeam.shortName || playerTeam.name,
          flag: playerTeam.flag || '',
          logo: playerTeam.logo || '',
          teamId: playerTeam.teamId || ''
        } : null,
        opponentTeam: opponentTeam ? {
          name: opponentTeam.name,
          shortName: opponentTeam.shortName || opponentTeam.name,
          flag: opponentTeam.flag || '',
          logo: opponentTeam.logo || '',
          teamId: opponentTeam.teamId || ''
        } : null,
        batting: {
          runs: batRuns,
          balls: batBalls,
          fours: batFours,
          sixes: batSixes,
          outStatus,
          strikeRate: batSR,
          didNotBat: !!stats.batting?.didNotBat,
          fastestFiftyBalls: stats.batting?.fastestFiftyBalls || null,
          fastestHundredBalls: stats.batting?.fastestHundredBalls || null
        },
        bowling: {
          overs: oversNum,
          maidens,
          runsConceded,
          wickets,
          fiveWickets: Number(stats.bowling?.fiveWickets) || 0,
          hattricks: Number(stats.bowling?.hattricks) || 0,
          economy: bowlEcon,
          didNotBowl: !!stats.bowling?.didNotBowl
        },
        fielding: {
          catches: stats.fielding?.catches || 0,
          stumpings: stats.fielding?.stumpings || 0,
          runOuts: stats.fielding?.runOuts || 0
        },
        isMvp,
        // Flat legacy fields for chart backwards compatibility
        runs: batRuns,
        balls: batBalls,
        strikeRate: batSR,
        wickets,
        runsConceded,
        overs: oversNum,
        economy: bowlEcon
      };
    }).filter(item => item !== null);

    const responsePayload = {
      success: true,
      data: history
    };
    cacheManager.set(cacheKey, responsePayload, 5 * 60 * 1000);
    res.json(responsePayload);
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updatePlayer = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name } = req.body;
    if (!Types.ObjectId.isValid(req.params.id)) {
      res.status(400).json({ success: false, message: 'Invalid player ID' });
      return;
    }
    const playerId = new Types.ObjectId(req.params.id);
    const userId = (req as any).user?._id;
    if (!name || !String(name).trim()) {
      res.status(400).json({ success: false, message: 'Player name is required' });
      return;
    }
    const existing = await playerRepository.findById(playerId);
    if (!existing) {
      res.status(404).json({ success: false, message: 'Player not found' });
      return;
    }
    if (userId && (existing as any).createdBy && (existing as any).createdBy.toString() !== userId.toString()) {
      res.status(403).json({ success: false, message: 'Not authorized to update this player' });
      return;
    }
    const player = await playerRepository.update(playerId, { name: String(name).trim() });
    cacheManager.invalidateAllStats();
    res.json({ success: true, data: player });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deletePlayer = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!Types.ObjectId.isValid(req.params.id)) {
      res.status(400).json({ success: false, message: 'Invalid player ID' });
      return;
    }
    const playerId = new Types.ObjectId(req.params.id);
    const userId = (req as any).user?._id;
    const existing = await playerRepository.findById(playerId);
    if (!existing) {
      res.status(404).json({ success: false, message: 'Player not found' });
      return;
    }
    if (userId && (existing as any).createdBy && (existing as any).createdBy.toString() !== userId.toString()) {
      res.status(403).json({ success: false, message: 'Not authorized to delete this player' });
      return;
    }
    await playerRepository.delete(playerId);
    cacheManager.invalidateAllStats();
    res.json({ success: true, message: 'Player deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const TEAM_META_MAP: Record<string, { flag: string; shortName: string; color: string }> = {
  'INT_IND': { flag: '🇮🇳', shortName: 'IND', color: '#138808' },
  'INT_AUS': { flag: '🇦🇺', shortName: 'AUS', color: '#FFCD00' },
  'INT_ENG': { flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', shortName: 'ENG', color: '#002B7F' },
  'INT_RSA': { flag: '🇿🇦', shortName: 'SA', color: '#007A3D' },
  'INT_NZL': { flag: '🇳🇿', shortName: 'NZ', color: '#000000' },
  'INT_PAK': { flag: '🇵🇰', shortName: 'PAK', color: '#115740' },
  'INT_SRI': { flag: '🇱🇰', shortName: 'SL', color: '#8D153A' },
  'INT_WI': { flag: '🌴', shortName: 'WI', color: '#7B002C' },
  'INT_AFG': { flag: '🇦🇫', shortName: 'AFG', color: '#007A3D' },
  'INT_BAN': { flag: '🇧🇩', shortName: 'BAN', color: '#006A4E' },
  'INT_ZIM': { flag: '🇿🇼', shortName: 'ZIM', color: '#DE2010' },
  'INT_IRE': { flag: '🇮🇪', shortName: 'IRE', color: '#169B62' },
  'IPL_CSK': { flag: '🦁', shortName: 'CSK', color: '#FDB913' },
  'IPL_MI': { flag: '🌀', shortName: 'MI', color: '#004BA0' },
  'IPL_RCB': { flag: '🔴', shortName: 'RCB', color: '#EC1C24' },
  'IPL_KKR': { flag: '⚔️', shortName: 'KKR', color: '#3A225D' },
  'IPL_DC': { flag: '🐯', shortName: 'DC', color: '#0078FF' },
  'IPL_GT': { flag: '⚡', shortName: 'GT', color: '#1B2133' },
  'IPL_RR': { flag: '👑', shortName: 'RR', color: '#EA1A85' },
  'IPL_SRH': { flag: '🦅', shortName: 'SRH', color: '#F26522' },
  'IPL_LSG': { flag: '🏏', shortName: 'LSG', color: '#0057E7' },
  'IPL_PBKS': { flag: '🦁', shortName: 'PBKS', color: '#ED1B24' },
};

function formatTeamInfo(teamDoc: any) {
  if (!teamDoc) return null;
  const teamId = teamDoc.teamId || '';
  const meta = TEAM_META_MAP[teamId] || {};
  const name = teamDoc.displayName || teamDoc.officialName || teamDoc.name || 'Team';
  return {
    teamId: teamId || undefined,
    name,
    shortName: meta.shortName || teamDoc.shortName || teamDoc.abbreviation || name.slice(0, 3).toUpperCase(),
    flag: meta.flag || (teamDoc.teamType === 'international' ? '🇮🇳' : '🏏'),
    logo: teamDoc.logoUrl || teamDoc.logo || null,
    color: meta.color || '#007AFF'
  };
}

function resolvePlayerTeam(
  playerDoc: any,
  division: string,
  lastTeamId: any,
  teamMap: Map<string, any>,
  teamByCodeMap: Map<string, any>,
  playerToTeamMap: Map<string, any>
) {
  if (!playerDoc) return null;

  const natCode = playerDoc.nationalTeamId;
  const iplCode = playerDoc.iplTeamId;
  const country = playerDoc.country;

  // 1. If looking at IPL division, prioritize player's IPL franchise
  if (division === 'ipl') {
    if (iplCode && teamByCodeMap.has(iplCode)) {
      return formatTeamInfo(teamByCodeMap.get(iplCode));
    }
  }

  // 2. If looking at International division, prioritize player's country / national team
  if (division === 'international') {
    if (natCode && teamByCodeMap.has(natCode)) {
      return formatTeamInfo(teamByCodeMap.get(natCode));
    }
    if (country && country.toLowerCase() === 'india' && teamByCodeMap.has('INT_IND')) {
      return formatTeamInfo(teamByCodeMap.get('INT_IND'));
    }
  }

  // 3. For 'all' division:
  if (division === 'all') {
    // If player has a national team, prefer that (e.g. India)
    if (natCode && teamByCodeMap.has(natCode)) {
      return formatTeamInfo(teamByCodeMap.get(natCode));
    }
    if (country && country.toLowerCase() === 'india' && teamByCodeMap.has('INT_IND')) {
      return formatTeamInfo(teamByCodeMap.get('INT_IND'));
    }
    if (iplCode && teamByCodeMap.has(iplCode)) {
      return formatTeamInfo(teamByCodeMap.get(iplCode));
    }
  }

  // 4. Fallback to last team from match stats if valid
  if (lastTeamId && teamMap.has(lastTeamId.toString())) {
    return formatTeamInfo(teamMap.get(lastTeamId.toString()));
  }

  // 5. Fallback to playerToTeamMap
  const pIdStr = playerDoc._id?.toString();
  if (pIdStr && playerToTeamMap.has(pIdStr)) {
    return playerToTeamMap.get(pIdStr);
  }

  return null;
}

export const getLeaderboard = async (req: Request, res: Response): Promise<void> => {
  try {
    const division = ((req.query.division as string) || 'all').toLowerCase();
    const format = ((req.query.format as string) || 'all').toLowerCase();
    const userId = (req as any).user?._id;
    const cacheKey = `leaderboard_${division}_${format}_${userId || 'anon'}`;
    const cached = cacheManager.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const { Team } = await import('../models/Team');
    const { PlayerMatchStats } = await import('../models/PlayerMatchStats');
    const { Player } = await import('../models/Player');

    const userTeamFilter: any = userId ? { createdBy: userId } : {};
    const allTeams = await Team.find(userTeamFilter).lean();
    const teamMap = new Map(allTeams.map(t => [t._id.toString(), t]));
    const teamByCodeMap = new Map<string, any>(allTeams.filter(t => !!t.teamId).map(t => [t.teamId as string, t]));
    const playerToTeamMap = new Map<string, any>();

    const userPlayerFilter: any = userId ? { createdBy: userId } : {};
    const userPlayers = await Player.find(userPlayerFilter).select('_id');
    const userPlayerIds = userPlayers.map(p => p._id);

    for (const t of allTeams) {
      if (t.players && Array.isArray(t.players)) {
        for (const p of t.players) {
          if (!playerToTeamMap.has(p.toString())) {
            playerToTeamMap.set(p.toString(), formatTeamInfo(t));
          }
        }
      }
    }

    const resolveMatchOpponent = (matchDoc: any, playerTeamId: any) => {
      if (!matchDoc) return null;
      const teamAId = matchDoc.teamA?._id?.toString() || matchDoc.teamA?.toString();
      const teamBId = matchDoc.teamB?._id?.toString() || matchDoc.teamB?.toString();
      const pTeamIdStr = playerTeamId?.toString();

      const oppId = pTeamIdStr === teamAId ? teamBId : teamAId;
      if (oppId && teamMap.has(oppId)) {
        return formatTeamInfo(teamMap.get(oppId));
      }
      return null;
    };

    const fetchFastestInnings = async (filter: any) => {
      const minMilestoneDate = new Date('2026-10-10T00:00:00.000Z');

      const f50Docs = await PlayerMatchStats.find({
        ...filter,
        $or: [
          { 'batting.fastestFiftyBalls': { $gt: 0 } },
          { 'batting.runs': { $gte: 50 } }
        ]
      })
        .populate('playerId')
        .populate('matchId')
        .lean();

      const topFastestFifties: any[] = [];
      for (const s of f50Docs) {
        const matchDoc = (s as any).matchId;
        const matchDate = matchDoc?.date ? new Date(matchDoc.date) : ((s as any).createdAt ? new Date((s as any).createdAt) : null);
        const hasExplicitF50 = typeof (s as any).batting?.fastestFiftyBalls === 'number' && (s as any).batting.fastestFiftyBalls > 0;
        if (!hasExplicitF50 && (!matchDate || matchDate < minMilestoneDate)) continue;

        const fBalls = (s as any).batting?.fastestFiftyBalls || ((s as any).batting?.runs >= 50 && (s as any).batting?.balls > 0 ? (s as any).batting.balls : null);
        if (!fBalls || fBalls <= 0) continue;
        const pDoc = (s as any).playerId;
        const teamInfo = resolvePlayerTeam(pDoc, division, (s as any).teamId, teamMap, teamByCodeMap, playerToTeamMap);
        const oppInfo = resolveMatchOpponent(matchDoc, (s as any).teamId);

        topFastestFifties.push({
          _id: s._id,
          id: s._id.toString(),
          playerId: pDoc ? { _id: pDoc._id, name: pDoc.name } : { _id: (s as any).playerId, name: (s as any).playerName },
          playerProfileId: pDoc?._id || (s as any).playerId,
          playerName: pDoc?.name || (s as any).playerName,
          team: teamInfo,
          opponent: oppInfo,
          date: matchDoc?.date || (s as any).createdAt,
          venue: matchDoc?.venueId?.name || null,
          fastestFiftyBalls: fBalls,
          batting: {
            runs: (s as any).batting?.runs || 0,
            balls: (s as any).batting?.balls || 0,
            fours: (s as any).batting?.fours || 0,
            sixes: (s as any).batting?.sixes || 0,
            outStatus: (s as any).batting?.outStatus || 'out',
            fastestFifty: fBalls,
            highestScore: (s as any).batting?.runs || 0,
            matches: 1,
            fifties: 1,
            hundreds: ((s as any).batting?.runs || 0) >= 100 ? 1 : 0
          }
        });
      }

      topFastestFifties.sort((a, b) => {
        if (a.fastestFiftyBalls !== b.fastestFiftyBalls) {
          return a.fastestFiftyBalls - b.fastestFiftyBalls;
        }
        return b.batting.runs - a.batting.runs;
      });

      const f100Docs = await PlayerMatchStats.find({
        ...filter,
        $or: [
          { 'batting.fastestHundredBalls': { $gt: 0 } },
          { 'batting.runs': { $gte: 100 } }
        ]
      })
        .populate('playerId')
        .populate('matchId')
        .lean();

      const topFastestHundreds: any[] = [];
      for (const s of f100Docs) {
        const matchDoc = (s as any).matchId;
        const matchDate = matchDoc?.date ? new Date(matchDoc.date) : ((s as any).createdAt ? new Date((s as any).createdAt) : null);
        const hasExplicitF100 = typeof (s as any).batting?.fastestHundredBalls === 'number' && (s as any).batting.fastestHundredBalls > 0;
        if (!hasExplicitF100 && (!matchDate || matchDate < minMilestoneDate)) continue;

        const fBalls = (s as any).batting?.fastestHundredBalls || ((s as any).batting?.runs >= 100 && (s as any).batting?.balls > 0 ? (s as any).batting.balls : null);
        if (!fBalls || fBalls <= 0) continue;
        const pDoc = (s as any).playerId;
        const teamInfo = resolvePlayerTeam(pDoc, division, (s as any).teamId, teamMap, teamByCodeMap, playerToTeamMap);
        const oppInfo = resolveMatchOpponent(matchDoc, (s as any).teamId);

        topFastestHundreds.push({
          _id: s._id,
          id: s._id.toString(),
          playerId: pDoc ? { _id: pDoc._id, name: pDoc.name } : { _id: (s as any).playerId, name: (s as any).playerName },
          playerProfileId: pDoc?._id || (s as any).playerId,
          playerName: pDoc?.name || (s as any).playerName,
          team: teamInfo,
          opponent: oppInfo,
          date: matchDoc?.date || (s as any).createdAt,
          venue: matchDoc?.venueId?.name || null,
          fastestHundredBalls: fBalls,
          batting: {
            runs: (s as any).batting?.runs || 0,
            balls: (s as any).batting?.balls || 0,
            fours: (s as any).batting?.fours || 0,
            sixes: (s as any).batting?.sixes || 0,
            outStatus: (s as any).batting?.outStatus || 'out',
            fastestHundred: fBalls,
            highestScore: (s as any).batting?.runs || 0,
            matches: 1,
            fifties: ((s as any).batting?.runs || 0) >= 50 && ((s as any).batting?.runs || 0) < 100 ? 1 : 0,
            hundreds: 1
          }
        });
      }

      topFastestHundreds.sort((a, b) => {
        if (a.fastestHundredBalls !== b.fastestHundredBalls) {
          return a.fastestHundredBalls - b.fastestHundredBalls;
        }
        return b.batting.runs - a.batting.runs;
      });

      return {
        topFastestFifties: topFastestFifties.slice(0, 15),
        topFastestHundreds: topFastestHundreds.slice(0, 15)
      };
    };

    if (division === 'all' && format === 'all') {
      const baseFilter: any = { 'batting.runs': { $gt: 0 } };
      if (userId) baseFilter.playerId = { $in: userPlayerIds };
      const topBatsmenDocs = await careerStatsRepository.find(
        baseFilter,
        { sort: { 'batting.runs': -1 }, limit: 200, populate: 'playerId' }
      );

      const bowlFilter: any = { 'bowling.wickets': { $gt: 0 } };
      if (userId) bowlFilter.playerId = { $in: userPlayerIds };
      const topBowlersDocs = await careerStatsRepository.find(
        bowlFilter,
        { sort: { 'bowling.wickets': -1 }, limit: 200, populate: 'playerId' }
      );

      // Query all wicket-taking bowling spells for Best Bowling figures in division=all
      const allSpellsAll = await PlayerMatchStats.find({
        ...(userId ? { playerId: { $in: userPlayerIds } } : {}),
        'bowling.wickets': { $gt: 0 }
      })
        .sort({ 'bowling.wickets': -1, 'bowling.runsConceded': 1, 'bowling.overs': 1 })
        .populate('playerId', 'name fullName country nationalTeamId iplTeamId')
        .populate('matchId', 'date teamA teamB')
        .lean();

      const playerBestBowlingMapAll = new Map<string, { wickets: number; runs: number }>();
      for (const spell of allSpellsAll) {
        const pIdStr = (spell.playerId as any)?._id?.toString() || spell.playerId?.toString();
        if (!pIdStr) continue;
        const w = spell.bowling?.wickets || 0;
        const r = spell.bowling?.runsConceded || 0;
        const existing = playerBestBowlingMapAll.get(pIdStr);
        if (!existing) {
          playerBestBowlingMapAll.set(pIdStr, { wickets: w, runs: r });
        } else {
          if (w > existing.wickets || (w === existing.wickets && r < existing.runs)) {
            playerBestBowlingMapAll.set(pIdStr, { wickets: w, runs: r });
          }
        }
      }

      const topBatsmen = topBatsmenDocs.map((item: any) => {
        const pDoc = item.playerId;
        const teamInfo = resolvePlayerTeam(pDoc, 'all', null, teamMap, teamByCodeMap, playerToTeamMap);
        const playerObj = pDoc ? { _id: pDoc._id, name: pDoc.name, country: pDoc.country, nationalTeamId: pDoc.nationalTeamId, iplTeamId: pDoc.iplTeamId } : { _id: item.playerId || item._id, name: item.playerName || 'Player' };
        return {
          ...item.toObject ? item.toObject() : item,
          playerId: playerObj,
          playerProfileId: playerObj._id,
          team: teamInfo
        };
      });

      const topBowlers = topBowlersDocs.map((item: any) => {
        const pDoc = item.playerId;
        const teamInfo = resolvePlayerTeam(pDoc, 'all', null, teamMap, teamByCodeMap, playerToTeamMap);
        const playerObj = pDoc ? { _id: pDoc._id, name: pDoc.name, country: pDoc.country, nationalTeamId: pDoc.nationalTeamId, iplTeamId: pDoc.iplTeamId } : { _id: item.playerId || item._id, name: item.playerName || 'Player' };
        const rawObj = item.toObject ? item.toObject() : item;
        const existingBest = rawObj.bowling?.bestBowling;
        const resolvedBest = (existingBest && (existingBest.wickets > 0 || existingBest.runs > 0))
          ? existingBest
          : (playerBestBowlingMapAll.get(item.playerId?._id?.toString() || item.playerId?.toString()) || { wickets: 0, runs: 0 });

        return {
          ...rawObj,
          playerId: playerObj,
          playerProfileId: playerObj._id,
          team: teamInfo,
          bowling: {
            ...rawObj.bowling,
            bestBowling: resolvedBest
          }
        };
      });

      const mvpFilter: any = { mvps: { $gt: 0 } };
      if (userId) mvpFilter.playerId = { $in: userPlayerIds };
      const topMvpsDocs = await careerStatsRepository.find(
        mvpFilter,
        { sort: { mvps: -1, 'batting.runs': -1 }, limit: 200, populate: 'playerId' }
      );

      const topMvps = topMvpsDocs.map((item: any) => {
        const pDoc = item.playerId;
        const teamInfo = resolvePlayerTeam(pDoc, 'all', null, teamMap, teamByCodeMap, playerToTeamMap);
        const playerObj = pDoc ? { _id: pDoc._id, name: pDoc.name, country: pDoc.country, nationalTeamId: pDoc.nationalTeamId, iplTeamId: pDoc.iplTeamId } : { _id: item.playerId || item._id, name: item.playerName || 'Player' };
        return {
          ...item.toObject ? item.toObject() : item,
          playerId: playerObj,
          playerProfileId: playerObj._id,
          team: teamInfo
        };
      });

      const fieldFilter: any = {
        $or: [
          { 'fielding.catches': { $gt: 0 } },
          { 'fielding.runOuts': { $gt: 0 } },
          { 'fielding.stumpings': { $gt: 0 } },
          { matches: { $gt: 0 } }
        ]
      };
      if (userId) fieldFilter.playerId = { $in: userPlayerIds };
      const topFieldersDocs = await careerStatsRepository.find(
        fieldFilter,
        { sort: { 'fielding.catches': -1, 'fielding.runOuts': -1, matches: -1 }, limit: 200, populate: 'playerId' }
      );

      const topFielders = topFieldersDocs.map((item: any) => {
        const pDoc = item.playerId;
        const teamInfo = resolvePlayerTeam(pDoc, 'all', null, teamMap, teamByCodeMap, playerToTeamMap);
        const playerObj = pDoc ? { _id: pDoc._id, name: pDoc.name, country: pDoc.country, nationalTeamId: pDoc.nationalTeamId, iplTeamId: pDoc.iplTeamId } : { _id: item.playerId || item._id, name: item.playerName || 'Player' };
        return {
          ...item.toObject ? item.toObject() : item,
          playerId: playerObj,
          playerProfileId: playerObj._id,
          team: teamInfo
        };
      });

      const fastestInnings = await fetchFastestInnings(userId ? { playerId: { $in: userPlayerIds } } : {});

      // Top 10 Best Bowling figures in a match across past matches in division=all
      const topBestBowling = allSpellsAll.slice(0, 10).map((s: any) => {
        const pDoc = s.playerId;
        const teamInfo = resolvePlayerTeam(pDoc, 'all', s.teamId, teamMap, teamByCodeMap, playerToTeamMap);
        const oppInfo = resolveMatchOpponent(s.matchId, s.teamId);
        const wkts = s.bowling?.wickets || 0;
        const runs = s.bowling?.runsConceded || 0;
        const overs = s.bowling?.overs || 0;
        const maidens = s.bowling?.maidens || 0;
        const econ = overs > 0 ? (runs / overs).toFixed(2) : '0.00';
        const pName = pDoc?.fullName || pDoc?.name || s.playerName;

        return {
          _id: s._id,
          id: s._id.toString(),
          playerId: pDoc ? { _id: pDoc._id, name: pDoc.name, fullName: pDoc.fullName } : { _id: s.playerId, name: s.playerName },
          playerProfileId: pDoc?._id || s.playerId,
          playerName: pName,
          team: teamInfo,
          opponent: oppInfo,
          date: (s.matchId as any)?.date || s.createdAt,
          isMatchSpell: true,
          bowling: {
            wickets: wkts,
            runsConceded: runs,
            overs,
            maidens,
            economy: econ,
            bestBowling: { wickets: wkts, runs }
          }
        };
      });

      const responsePayload = {
        success: true,
        data: {
          division: 'all',
          format: 'all',
          topBatsmen,
          topBowlers,
          topFielders,
          topMvps,
          topFastestFifties: fastestInnings.topFastestFifties,
          topFastestHundreds: fastestInnings.topFastestHundreds,
          topBestBowling
        }
      };
      cacheManager.set(cacheKey, responsePayload, 5 * 60 * 1000);
      res.json(responsePayload);
      return;
    }

    // 1. Resolve format matches if format !== 'all'
    let formatMatchIds: any[] | null = null;
    if (format !== 'all') {
      const { Match } = await import('../models/Match');
      const { RatingService } = await import('../services/RatingService');
      const matchFilter: any = userId ? { createdBy: userId } : {};
      const allMatches = await Match.find(matchFilter).select('_id overs format date').lean();
      const targetFmt = format.toUpperCase();
      const matched = allMatches.filter(m => {
        return RatingService.detectMatchFormat({ format: m.format, overs: m.overs }) === targetFmt;
      });
      formatMatchIds = matched.map(m => m._id);
    }

    // 2. Filter by division (International or IPL)
    let matchingTeamIds: any[] | null = null;
    if (division !== 'all') {
      let teamFilter: any = {};
      if (division === 'international') {
        teamFilter = {
          $or: [
            { teamId: 'INT_IND' },
            { name: { $regex: /^india$/i } }
          ]
        };
      } else if (division === 'ipl') {
        teamFilter = {
          $or: [
            { league: { $regex: /^IPL$/i } },
            { teamType: 'franchise' },
            { teamId: { $regex: /^IPL_/i } }
          ]
        };
      }
      if (userId) {
        teamFilter.createdBy = userId;
      }

      const matchingTeams = await Team.find(teamFilter).select('_id');
      matchingTeamIds = matchingTeams.map(t => t._id);
    }

    const matchStatsFilter: any = {};
    if (formatMatchIds !== null) {
      matchStatsFilter.matchId = { $in: formatMatchIds };
    }
    if (matchingTeamIds !== null) {
      matchStatsFilter.teamId = { $in: matchingTeamIds };
    }
    if (userId) matchStatsFilter.playerId = { $in: userPlayerIds };

    // Aggregate Batting Stats for this division
    const battingAgg = await PlayerMatchStats.aggregate([
      { $match: matchStatsFilter },
      {
        $group: {
          _id: '$playerId',
          playerName: { $first: '$playerName' },
          lastTeamId: { $last: '$teamId' },
          matches: { $sum: 1 },
          innings: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $gt: ['$batting.balls', 0] },
                    { $gt: ['$batting.runs', 0] },
                    { $eq: ['$batting.didNotBat', false] },
                    { $in: [{ $toLower: { $ifNull: ['$batting.outStatus', ''] } }, ['bowled', 'caught', 'lbw', 'run out', 'run_out', 'stumped', 'not_out', 'not out', 'hit wicket']] }
                  ]
                },
                1,
                0
              ]
            }
          },
          runs: { $sum: '$batting.runs' },
          balls: { $sum: '$batting.balls' },
          fours: { $sum: '$batting.fours' },
          sixes: { $sum: '$batting.sixes' },
          highestScore: { $max: '$batting.runs' },
          notOuts: {
            $sum: {
              $cond: [
                { $in: [{ $toLower: { $ifNull: ['$batting.outStatus', ''] } }, ['not_out', 'not out']] },
                1,
                0
              ]
            }
          },
          fifties: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $gte: ['$batting.runs', 50] },
                    { $lt: ['$batting.runs', 100] }
                  ]
                },
                1,
                0
              ]
            }
          },
          hundreds: {
            $sum: {
              $cond: [
                { $gte: ['$batting.runs', 100] },
                1,
                0
              ]   
            }
          },
          fastestFifty: {
            $min: {
              $cond: [
                { $gt: ['$batting.fastestFiftyBalls', 0] },
                '$batting.fastestFiftyBalls',
                '$$REMOVE'
              ]
            }
          },
          fastestHundred: {
            $min: {
              $cond: [
                { $gt: ['$batting.fastestHundredBalls', 0] },
                '$batting.fastestHundredBalls',
                '$$REMOVE'
              ]
            }
          }
        }
      },
      { $match: { runs: { $gt: 0 } } },
      { $sort: { runs: -1 } },
      { $limit: 200 }
    ]);

    // Aggregate Bowling Stats for this division
    const bowlingAgg = await PlayerMatchStats.aggregate([
      { $match: matchStatsFilter },
      {
        $group: {
          _id: '$playerId',
          playerName: { $first: '$playerName' },
          lastTeamId: { $last: '$teamId' },
          matches: { $sum: 1 },
          innings: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $gt: ['$bowling.overs', 0] },
                    { $gt: ['$bowling.wickets', 0] },
                    { $gt: ['$bowling.runsConceded', 0] },
                    { $eq: ['$bowling.didNotBowl', false] }
                  ]
                },
                1,
                0
              ]
            }
          },
          overs: { $sum: '$bowling.overs' },
          maidens: { $sum: '$bowling.maidens' },
          runsConceded: { $sum: '$bowling.runsConceded' },
          wickets: { $sum: '$bowling.wickets' },
          fiveWickets: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $gte: ['$bowling.wickets', 5] },
                    { $gt: [{ $ifNull: ['$bowling.fiveWickets', 0] }, 0] }
                  ]
                },
                { $ifNull: ['$bowling.fiveWickets', 1] },
                0
              ]
            }
          },
          hattricks: { $sum: { $ifNull: ['$bowling.hattricks', 0] } }
        }
      },
      { $match: { wickets: { $gt: 0 } } },
      { $sort: { wickets: -1 } },
      { $limit: 200 }
    ]);

    // Aggregate Fielding Stats for this division
    const fieldingAgg = await PlayerMatchStats.aggregate([
      { $match: matchStatsFilter },
      {
        $group: {
          _id: '$playerId',
          playerName: { $first: '$playerName' },
          lastTeamId: { $last: '$teamId' },
          matches: { $sum: 1 },
          catches: { $sum: '$fielding.catches' },
          runOuts: { $sum: '$fielding.runOuts' },
          stumpings: { $sum: '$fielding.stumpings' }
        }
      },
      {
        $match: {
          $or: [
            { catches: { $gt: 0 } },
            { runOuts: { $gt: 0 } },
            { stumpings: { $gt: 0 } },
            { matches: { $gt: 0 } }
          ]
        }
      },
      { $sort: { catches: -1, runOuts: -1 } },
      { $limit: 200 }
    ]);

    // Populate player info so it matches CareerStats structure
    const playerIds = Array.from(new Set([...battingAgg.map(b => b._id), ...bowlingAgg.map(b => b._id), ...fieldingAgg.map(f => f._id)]));
    const playersList = await Player.find({ _id: { $in: playerIds } }).select('_id name fullName country nationalTeamId iplTeamId');
    const playerMap = new Map(playersList.map(p => [p._id.toString(), p]));

    // Compute MVPs strictly within the active division & format filter
    const { Match } = await import('../models/Match');
    const mvpMatchFilter: any = { mvp: { $exists: true, $ne: null } };
    if (userId) mvpMatchFilter.createdBy = userId;
    if (formatMatchIds !== null) mvpMatchFilter._id = { $in: formatMatchIds };
    if (matchingTeamIds !== null) {
      mvpMatchFilter.$or = [
        { teamA: { $in: matchingTeamIds } },
        { teamB: { $in: matchingTeamIds } }
      ];
    }
    const mvpMatches = await Match.find(mvpMatchFilter)
      .populate('mvp', 'name fullName country nationalTeamId iplTeamId')
      .lean();

    let eligibleMvpPairs: Set<string> | null = null;
    if (matchingTeamIds !== null && mvpMatches.length > 0) {
      const mvpPmsRows = await PlayerMatchStats.find({
        matchId: { $in: mvpMatches.map((m: any) => m._id) },
        teamId: { $in: matchingTeamIds },
      })
        .select('matchId playerId')
        .lean();
      eligibleMvpPairs = new Set(
        mvpPmsRows.map((r: any) => `${r.matchId?.toString()}_${r.playerId?.toString()}`)
      );
    }

    const divisionMvpCountMap = new Map<string, { count: number; player: any }>();
    for (const m of mvpMatches as any[]) {
      const p = m.mvp;
      if (!p?._id) continue;
      const pIdStr = p._id.toString();
      if (eligibleMvpPairs !== null && !eligibleMvpPairs.has(`${m._id.toString()}_${pIdStr}`)) {
        const isIntlFallback = division === 'international' && p.nationalTeamId === 'INT_IND';
        const isIplFallback = division === 'ipl';
        if (!isIntlFallback && !isIplFallback) continue;
      }
      const existing = divisionMvpCountMap.get(pIdStr) || { count: 0, player: p };
      existing.count++;
      divisionMvpCountMap.set(pIdStr, existing);
    }

    const mvpMap = new Map(
      Array.from(divisionMvpCountMap.entries()).map(([id, entry]) => [id, entry.count])
    );

    const topBatsmen = battingAgg.map(b => {
      const pDoc = playerMap.get(b._id?.toString());
      const teamInfo = resolvePlayerTeam(pDoc, division, b.lastTeamId, teamMap, teamByCodeMap, playerToTeamMap);

      return {
        _id: b._id,
        playerId: pDoc ? { _id: pDoc._id, name: pDoc.name } : { _id: b._id, name: b.playerName || 'Player' },
        playerName: pDoc?.name || b.playerName,
        team: teamInfo,
        mvps: mvpMap.get(b._id?.toString()) || 0,
        batting: {
          matches: b.matches,
          innings: b.innings ?? b.matches,
          runs: b.runs,
          balls: b.balls,
          fours: b.fours,
          sixes: b.sixes,
          fifties: b.fifties,
          hundreds: b.hundreds,
          highestScore: b.highestScore,
          notOuts: b.notOuts,
          fastestFifty: b.fastestFifty || null,
          fastestHundred: b.fastestHundred || null
        }
      };
    });

    // Query all wicket-taking bowling spells for Best Bowling figures
    const allBowlingSpells = await PlayerMatchStats.find({
      ...matchStatsFilter,
      'bowling.wickets': { $gt: 0 }
    })
      .sort({ 'bowling.wickets': -1, 'bowling.runsConceded': 1, 'bowling.overs': 1 })
      .populate('playerId', 'name fullName country nationalTeamId iplTeamId')
      .populate('matchId', 'date teamA teamB')
      .lean();

    const playerBestBowlingMap = new Map<string, { wickets: number; runs: number }>();
    for (const spell of allBowlingSpells) {
      const pIdStr = (spell.playerId as any)?._id?.toString() || spell.playerId?.toString();
      if (!pIdStr) continue;
      const w = spell.bowling?.wickets || 0;
      const r = spell.bowling?.runsConceded || 0;
      const existing = playerBestBowlingMap.get(pIdStr);
      if (!existing) {
        playerBestBowlingMap.set(pIdStr, { wickets: w, runs: r });
      } else {
        if (w > existing.wickets || (w === existing.wickets && r < existing.runs)) {
          playerBestBowlingMap.set(pIdStr, { wickets: w, runs: r });
        }
      }
    }

    const topBowlers = bowlingAgg.map(bw => {
      const pDoc = playerMap.get(bw._id?.toString());
      const teamInfo = resolvePlayerTeam(pDoc, division, bw.lastTeamId, teamMap, teamByCodeMap, playerToTeamMap);
      const best = playerBestBowlingMap.get(bw._id?.toString()) || { wickets: 0, runs: 0 };

      return {
        _id: bw._id,
        playerId: pDoc ? { _id: pDoc._id, name: pDoc.name } : { _id: bw._id, name: bw.playerName || 'Player' },
        playerName: pDoc?.name || bw.playerName,
        team: teamInfo,
        mvps: mvpMap.get(bw._id?.toString()) || 0,
        matches: bw.matches,
        bowling: {
          matches: bw.matches,
          innings: bw.innings ?? 0,
          overs: bw.overs,
          maidens: bw.maidens,
          runsConceded: bw.runsConceded,
          wickets: bw.wickets,
          fiveWickets: bw.fiveWickets || 0,
          hattricks: bw.hattricks || 0,
          bestBowling: best
        }
      };
    });

    const topFielders = fieldingAgg.map(f => {
      const pDoc = playerMap.get(f._id?.toString());
      const teamInfo = resolvePlayerTeam(pDoc, division, f.lastTeamId, teamMap, teamByCodeMap, playerToTeamMap);

      return {
        _id: f._id,
        playerId: pDoc ? { _id: pDoc._id, name: pDoc.name } : { _id: f._id, name: f.playerName || 'Player' },
        playerName: pDoc?.name || f.playerName,
        team: teamInfo,
        mvps: mvpMap.get(f._id?.toString()) || 0,
        matches: f.matches,
        fielding: {
          catches: f.catches,
          runOuts: f.runOuts,
          stumpings: f.stumpings
        }
      };
    });

    const topMvps: any[] = Array.from(divisionMvpCountMap.values())
      .sort((a, b) => b.count - a.count)
      .map(entry => {
        const pDoc = entry.player;
        const teamInfo = resolvePlayerTeam(pDoc, division, null, teamMap, teamByCodeMap, playerToTeamMap);
        return {
          _id: pDoc._id,
          playerId: { _id: pDoc._id, name: pDoc.name, country: pDoc.country, nationalTeamId: pDoc.nationalTeamId, iplTeamId: pDoc.iplTeamId },
          playerProfileId: pDoc._id,
          playerName: pDoc.name,
          team: teamInfo,
          mvps: entry.count
        };
      });

    const fastestInnings = await fetchFastestInnings(matchStatsFilter);

    // Top 10 Best Bowling figures in a match across past matches
    const topBestBowling = allBowlingSpells.slice(0, 10).map((s: any) => {
      const pDoc = s.playerId;
      const teamInfo = resolvePlayerTeam(pDoc, division, s.teamId, teamMap, teamByCodeMap, playerToTeamMap);
      const oppInfo = resolveMatchOpponent(s.matchId, s.teamId);
      const wkts = s.bowling?.wickets || 0;
      const runs = s.bowling?.runsConceded || 0;
      const overs = s.bowling?.overs || 0;
      const maidens = s.bowling?.maidens || 0;
      const econ = overs > 0 ? (runs / overs).toFixed(2) : '0.00';
      const pName = pDoc?.fullName || pDoc?.name || s.playerName;

      return {
        _id: s._id,
        id: s._id.toString(),
        playerId: pDoc ? { _id: pDoc._id, name: pDoc.name, fullName: pDoc.fullName } : { _id: s.playerId, name: s.playerName },
        playerProfileId: pDoc?._id || s.playerId,
        playerName: pName,
        team: teamInfo,
        opponent: oppInfo,
        date: (s.matchId as any)?.date || s.createdAt,
        isMatchSpell: true,
        bowling: {
          wickets: wkts,
          runsConceded: runs,
          overs,
          maidens,
          economy: econ,
          bestBowling: { wickets: wkts, runs }
        }
      };
    });

    const responsePayload = {
      success: true,
      data: {
        division,
        format,
        topBatsmen,
        topBowlers,
        topFielders,
        topMvps,
        topFastestFifties: fastestInnings.topFastestFifties,
        topFastestHundreds: fastestInnings.topFastestHundreds,
        topBestBowling
      }
    };
    cacheManager.set(cacheKey, responsePayload, 5 * 60 * 1000);
    res.json(responsePayload);
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getCricketRecords = async (req: Request, res: Response): Promise<void> => {
  try {
    const division = ((req.query.division as string) || 'all').toLowerCase();
    const userId = (req as any).user?._id;
    const cacheKey = `records_${division}_${userId || 'anon'}`;
    const cached = cacheManager.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const { Team } = await import('../models/Team');
    const { PlayerMatchStats } = await import('../models/PlayerMatchStats');
    const { Player } = await import('../models/Player');
    const { CareerStats } = await import('../models/CareerStats');
    const { Match } = await import('../models/Match');

    // Load Teams
    const userTeamFilter: any = userId ? { createdBy: userId } : {};
    const allTeams = await Team.find(userTeamFilter).lean();
    const teamMap = new Map(allTeams.map(t => [t._id.toString(), t]));
    const teamByCodeMap = new Map<string, any>(allTeams.filter(t => !!t.teamId).map(t => [t.teamId as string, t]));
    const playerToTeamMap = new Map<string, any>();

    for (const t of allTeams) {
      if (t.players && Array.isArray(t.players)) {
        for (const p of t.players) {
          if (!playerToTeamMap.has(p.toString())) {
            playerToTeamMap.set(p.toString(), formatTeamInfo(t));
          }
        }
      }
    }

    // Load Players
    const userPlayerFilter: any = userId ? { createdBy: userId } : {};
    const userPlayers = await Player.find(userPlayerFilter).select('_id name fullName country nationalTeamId iplTeamId').lean();
    const userPlayerMap = new Map(userPlayers.map(p => [p._id.toString(), p]));
    const userPlayerIds = userPlayers.map(p => p._id);

    // Division filter on teams
    let matchingTeamIds: any[] = [];
    if (division === 'international') {
      matchingTeamIds = allTeams.filter(t => t.teamId === 'INT_IND' || (t.name && /^india$/i.test(t.name))).map(t => t._id);
    } else if (division === 'ipl') {
      matchingTeamIds = allTeams.filter(t => (t.league && /^IPL$/i.test(t.league)) || t.teamType === 'franchise' || (t.teamId && /^IPL_/i.test(t.teamId))).map(t => t._id);
    } else {
      matchingTeamIds = allTeams.map(t => t._id);
    }

    const matchStatsFilter: any = {};
    if (userId && userPlayerIds.length > 0) {
      matchStatsFilter.playerId = { $in: userPlayerIds };
    }
    if (division !== 'all' && matchingTeamIds.length > 0) {
      matchStatsFilter.teamId = { $in: matchingTeamIds };
    }

    const formatPlayerDisplay = (pDoc: any, fallbackName?: string) => {
      const name = pDoc?.name || fallbackName || 'Player';
      const fullName = pDoc?.fullName || name;
      return {
        _id: pDoc?._id || null,
        name,
        fullName
      };
    };

    const resolveMatchOpponent = (matchDoc: any, playerTeamId: any) => {
      if (!matchDoc) return null;
      const teamAId = matchDoc.teamA?._id?.toString() || matchDoc.teamA?.toString();
      const teamBId = matchDoc.teamB?._id?.toString() || matchDoc.teamB?.toString();
      const pTeamIdStr = playerTeamId?.toString();

      const oppId = pTeamIdStr === teamAId ? teamBId : teamAId;
      if (oppId && teamMap.has(oppId)) {
        return formatTeamInfo(teamMap.get(oppId));
      }
      return null;
    };

    // ==========================================
    // 0. WORLD NO. 1 REIGN RECORDS (CROWN DYNASTY)
    // ==========================================
    const rankingRecords: any[] = [];
    try {
      const ratingService = new RatingService();
      const rawReignRecs = await ratingService.getReignRecords(userId);
      for (const rec of rawReignRecs) {
        const pDoc = userPlayerMap.get(rec.playerId) || { _id: rec.playerId, name: rec.playerName };
        const teamInfo = resolvePlayerTeam(pDoc, division, null, teamMap, teamByCodeMap, playerToTeamMap);
        rankingRecords.push({
          id: rec.id,
          title: rec.title,
          category: 'World #1 Reign',
          badge: rec.badge,
          statValue: rec.statValue,
          statLabel: rec.statLabel,
          player: formatPlayerDisplay(pDoc, rec.playerName),
          team: teamInfo,
          opponent: null,
          details: rec.details,
          date: new Date(),
        });
      }
    } catch (reignErr) {
      console.warn('Could not fetch reign records:', reignErr);
    }

    // ==========================================
    // 1. INDIVIDUAL BATTING RECORDS (INNINGS)
    // ==========================================
    const battingRecords: any[] = [];

    // 1.1 Highest Individual Score
    const highestScoreDoc = await PlayerMatchStats.findOne({
      ...matchStatsFilter,
      'batting.runs': { $gt: 0 }
    })
      .sort({ 'batting.runs': -1, 'batting.balls': 1 })
      .populate('matchId')
      .populate('playerId')
      .lean();

    if (highestScoreDoc) {
      const pDoc = userPlayerMap.get(highestScoreDoc.playerId?._id?.toString()) || highestScoreDoc.playerId;
      const teamInfo = resolvePlayerTeam(pDoc, division, highestScoreDoc.teamId, teamMap, teamByCodeMap, playerToTeamMap);
      const oppInfo = resolveMatchOpponent(highestScoreDoc.matchId, highestScoreDoc.teamId);
      const isNotOut = ['not_out', 'not out'].includes((highestScoreDoc.batting?.outStatus || '').toLowerCase());
      const bRuns = highestScoreDoc.batting?.runs || 0;
      const bBalls = highestScoreDoc.batting?.balls || 0;
      const b4s = highestScoreDoc.batting?.fours || 0;
      const b6s = highestScoreDoc.batting?.sixes || 0;
      const bSR = bBalls > 0 ? ((bRuns / bBalls) * 100).toFixed(1) : '0.0';

      battingRecords.push({
        id: 'highest_score',
        title: 'Highest Individual Score',
        category: 'Inning Knockout',
        badge: '👑 ALL-TIME BEST',
        statValue: `${bRuns}${isNotOut ? '*' : ''} Runs`,
        statLabel: `${bBalls} Balls Faced`,
        player: formatPlayerDisplay(pDoc, highestScoreDoc.playerName),
        team: teamInfo,
        opponent: oppInfo,
        details: `${b4s} Fours · ${b6s} Sixes · SR ${bSR}`,
        date: (highestScoreDoc.matchId as any)?.date || highestScoreDoc.createdAt
      });
    }

    // 1.2 Fastest 50
    const fastestFiftyDoc = await PlayerMatchStats.findOne({
      ...matchStatsFilter,
      'batting.fastestFiftyBalls': { $gt: 0 }
    })
      .sort({ 'batting.fastestFiftyBalls': 1, 'batting.runs': -1 })
      .populate('matchId')
      .populate('playerId')
      .lean();

    if (fastestFiftyDoc) {
      const pDoc = userPlayerMap.get(fastestFiftyDoc.playerId?._id?.toString()) || fastestFiftyDoc.playerId;
      const teamInfo = resolvePlayerTeam(pDoc, division, fastestFiftyDoc.teamId, teamMap, teamByCodeMap, playerToTeamMap);
      const oppInfo = resolveMatchOpponent(fastestFiftyDoc.matchId, fastestFiftyDoc.teamId);
      const bBalls = fastestFiftyDoc.batting?.fastestFiftyBalls;
      const totalRuns = fastestFiftyDoc.batting?.runs || 50;

      battingRecords.push({
        id: 'fastest_fifty',
        title: 'Fastest Half-Century (50)',
        category: 'Milestone Blitz',
        badge: '⚡ LIGHTNING',
        statValue: `${bBalls} Balls`,
        statLabel: 'Reached 50 in',
        player: formatPlayerDisplay(pDoc, fastestFiftyDoc.playerName),
        team: teamInfo,
        opponent: oppInfo,
        details: `${totalRuns} runs in match knock`,
        date: (fastestFiftyDoc.matchId as any)?.date || fastestFiftyDoc.createdAt
      });
    }

    // 1.3 Fastest 100
    const fastestHundredDoc = await PlayerMatchStats.findOne({
      ...matchStatsFilter,
      'batting.fastestHundredBalls': { $gt: 0 }
    })
      .sort({ 'batting.fastestHundredBalls': 1, 'batting.runs': -1 })
      .populate('matchId')
      .populate('playerId')
      .lean();

    if (fastestHundredDoc) {
      const pDoc = userPlayerMap.get(fastestHundredDoc.playerId?._id?.toString()) || fastestHundredDoc.playerId;
      const teamInfo = resolvePlayerTeam(pDoc, division, fastestHundredDoc.teamId, teamMap, teamByCodeMap, playerToTeamMap);
      const oppInfo = resolveMatchOpponent(fastestHundredDoc.matchId, fastestHundredDoc.teamId);
      const bBalls = fastestHundredDoc.batting?.fastestHundredBalls;
      const totalRuns = fastestHundredDoc.batting?.runs || 100;

      battingRecords.push({
        id: 'fastest_hundred',
        title: 'Fastest Century (100)',
        category: 'Milestone Blitz',
        badge: '🚀 CENTURY BLITZ',
        statValue: `${bBalls} Balls`,
        statLabel: 'Reached 100 in',
        player: formatPlayerDisplay(pDoc, fastestHundredDoc.playerName),
        team: teamInfo,
        opponent: oppInfo,
        details: `${totalRuns} total runs in knock`,
        date: (fastestHundredDoc.matchId as any)?.date || fastestHundredDoc.createdAt
      });
    }

    // 1.4 Most Sixes in an Inning
    const mostSixesDoc = await PlayerMatchStats.findOne({
      ...matchStatsFilter,
      'batting.sixes': { $gt: 0 }
    })
      .sort({ 'batting.sixes': -1, 'batting.runs': -1 })
      .populate('matchId')
      .populate('playerId')
      .lean();

    if (mostSixesDoc) {
      const pDoc = userPlayerMap.get(mostSixesDoc.playerId?._id?.toString()) || mostSixesDoc.playerId;
      const teamInfo = resolvePlayerTeam(pDoc, division, mostSixesDoc.teamId, teamMap, teamByCodeMap, playerToTeamMap);
      const oppInfo = resolveMatchOpponent(mostSixesDoc.matchId, mostSixesDoc.teamId);
      const sixes = mostSixesDoc.batting?.sixes || 0;
      const runs = mostSixesDoc.batting?.runs || 0;

      battingRecords.push({
        id: 'most_sixes_inning',
        title: 'Most Sixes in an Inning',
        category: 'Power Hitting',
        badge: '💥 MAXIMUMS',
        statValue: `${sixes} Sixes`,
        statLabel: `${sixes * 6} Runs from Sixes alone`,
        player: formatPlayerDisplay(pDoc, mostSixesDoc.playerName),
        team: teamInfo,
        opponent: oppInfo,
        details: `${runs} runs scored in total`,
        date: (mostSixesDoc.matchId as any)?.date || mostSixesDoc.createdAt
      });
    }

    // 1.5 Most Fours in an Inning
    const mostFoursDoc = await PlayerMatchStats.findOne({
      ...matchStatsFilter,
      'batting.fours': { $gt: 0 }
    })
      .sort({ 'batting.fours': -1, 'batting.runs': -1 })
      .populate('matchId')
      .populate('playerId')
      .lean();

    if (mostFoursDoc) {
      const pDoc = userPlayerMap.get(mostFoursDoc.playerId?._id?.toString()) || mostFoursDoc.playerId;
      const teamInfo = resolvePlayerTeam(pDoc, division, mostFoursDoc.teamId, teamMap, teamByCodeMap, playerToTeamMap);
      const oppInfo = resolveMatchOpponent(mostFoursDoc.matchId, mostFoursDoc.teamId);
      const fours = mostFoursDoc.batting?.fours || 0;
      const runs = mostFoursDoc.batting?.runs || 0;

      battingRecords.push({
        id: 'most_fours_inning',
        title: 'Most Fours in an Inning',
        category: 'Boundary Precision',
        badge: '🏏 BOUNDARIES',
        statValue: `${fours} Fours`,
        statLabel: `${fours * 4} Runs from Boundaries`,
        player: formatPlayerDisplay(pDoc, mostFoursDoc.playerName),
        team: teamInfo,
        opponent: oppInfo,
        details: `${runs} runs scored in total`,
        date: (mostFoursDoc.matchId as any)?.date || mostFoursDoc.createdAt
      });
    }

    // 1.6 Highest Inning Strike Rate (min 20 runs, min 5 balls)
    const highSRDocs = await PlayerMatchStats.find({
      ...matchStatsFilter,
      'batting.runs': { $gte: 20 },
      'batting.balls': { $gte: 5 }
    })
      .populate('matchId')
      .populate('playerId')
      .lean();

    let bestSRDoc: any = null;
    let maxSR = 0;
    for (const doc of highSRDocs) {
      const bRuns = doc.batting?.runs || 0;
      const bBalls = doc.batting?.balls || 0;
      if (bBalls > 0) {
        const sr = (bRuns / bBalls) * 100;
        if (sr > maxSR) {
          maxSR = sr;
          bestSRDoc = doc;
        }
      }
    }

    if (bestSRDoc) {
      const pDoc = userPlayerMap.get(bestSRDoc.playerId?._id?.toString()) || bestSRDoc.playerId;
      const teamInfo = resolvePlayerTeam(pDoc, division, bestSRDoc.teamId, teamMap, teamByCodeMap, playerToTeamMap);
      const oppInfo = resolveMatchOpponent(bestSRDoc.matchId, bestSRDoc.teamId);
      const bRuns = bestSRDoc.batting?.runs || 0;
      const bBalls = bestSRDoc.batting?.balls || 0;

      battingRecords.push({
        id: 'highest_strike_rate',
        title: 'Highest Inning Strike Rate',
        category: 'Firepower Knock',
        badge: '🔥 FIREPOWER',
        statValue: `${maxSR.toFixed(1)} SR`,
        statLabel: `${bRuns} Runs off ${bBalls} Balls`,
        player: formatPlayerDisplay(pDoc, bestSRDoc.playerName),
        team: teamInfo,
        opponent: oppInfo,
        details: `Min 20 runs scored in match`,
        date: (bestSRDoc.matchId as any)?.date || bestSRDoc.createdAt
      });
    }

    // Pre-aggregate division-scoped PlayerMatchStats for career/season leaders (100% dynamic per division)
    const divisionPmsList = await PlayerMatchStats.find(matchStatsFilter)
      .select('playerId playerName batting bowling fielding')
      .lean();

    const toBalls = (overs: number): number => {
      const n = Number(overs) || 0;
      const full = Math.floor(n);
      return full * 6 + Math.round((n - full) * 10);
    };

    const divLeaderMap = new Map<
      string,
      {
        playerId: string;
        playerName: string;
        matches: number;
        runs: number;
        sixes: number;
        fours: number;
        fifties: number;
        hundreds: number;
        wickets: number;
        runsConceded: number;
        bowlBalls: number;
        catches: number;
        runOuts: number;
      }
    >();

    for (const row of divisionPmsList as any[]) {
      const pIdStr = row.playerId?.toString();
      if (!pIdStr) continue;
      const cur = divLeaderMap.get(pIdStr) || {
        playerId: pIdStr,
        playerName: row.playerName || 'Player',
        matches: 0,
        runs: 0,
        sixes: 0,
        fours: 0,
        fifties: 0,
        hundreds: 0,
        wickets: 0,
        runsConceded: 0,
        bowlBalls: 0,
        catches: 0,
        runOuts: 0,
      };
      cur.matches++;
      const r = Number(row.batting?.runs) || 0;
      if (!row.batting?.didNotBat) {
        cur.runs += r;
        cur.sixes += Number(row.batting?.sixes) || 0;
        cur.fours += Number(row.batting?.fours) || 0;
        if (r >= 100) cur.hundreds++;
        else if (r >= 50) cur.fifties++;
      }
      if (!row.bowling?.didNotBowl) {
        cur.wickets += Number(row.bowling?.wickets) || 0;
        cur.runsConceded += Number(row.bowling?.runsConceded) || 0;
        cur.bowlBalls += toBalls(Number(row.bowling?.overs) || 0);
      }
      cur.catches += Number(row.fielding?.catches) || 0;
      cur.runOuts += Number(row.fielding?.runOuts) || 0;
      divLeaderMap.set(pIdStr, cur);
    }

    const divLeaderArr = Array.from(divLeaderMap.values());

    // 1.7 Division / Career Leading Run Scorer (Orange Cap in IPL)
    const topRunLeader = [...divLeaderArr].filter(p => p.runs > 0).sort((a, b) => b.runs - a.runs)[0];
    if (topRunLeader) {
      const pDoc = userPlayerMap.get(topRunLeader.playerId) || { _id: topRunLeader.playerId, name: topRunLeader.playerName };
      const teamInfo = resolvePlayerTeam(pDoc, division, null, teamMap, teamByCodeMap, playerToTeamMap);

      battingRecords.push({
        id: 'career_runs_leader',
        title: division === 'ipl' ? 'IPL Leading Run Scorer (Orange Cap)' : 'All-Time Leading Run Scorer',
        category: division === 'ipl' ? 'IPL Orange Cap' : 'Career Hall of Fame',
        badge: division === 'ipl' ? '🧡 ORANGE CAP' : '🏆 LEGEND',
        statValue: `${topRunLeader.runs.toLocaleString()} Runs`,
        statLabel: `In ${topRunLeader.matches} Matches`,
        player: formatPlayerDisplay(pDoc, topRunLeader.playerName),
        team: teamInfo,
        opponent: null,
        details: `${topRunLeader.hundreds}x 100s · ${topRunLeader.fifties}x 50s registered`,
        date: null
      });
    }

    // 1.8 Most Sixes Overall in Division
    const topSixesLeader = [...divLeaderArr].filter(p => p.sixes > 0).sort((a, b) => b.sixes - a.sixes || b.runs - a.runs)[0];
    if (topSixesLeader) {
      const pDoc = userPlayerMap.get(topSixesLeader.playerId) || { _id: topSixesLeader.playerId, name: topSixesLeader.playerName };
      const teamInfo = resolvePlayerTeam(pDoc, division, null, teamMap, teamByCodeMap, playerToTeamMap);

      battingRecords.push({
        id: 'career_most_sixes',
        title: division === 'ipl' ? 'Most Sixes in IPL' : 'Most Career Sixes',
        category: 'Power Hitting King',
        badge: '💥 SIXES KING',
        statValue: `${topSixesLeader.sixes} Sixes`,
        statLabel: `${topSixesLeader.runs} Runs in ${topSixesLeader.matches}M`,
        player: formatPlayerDisplay(pDoc, topSixesLeader.playerName),
        team: teamInfo,
        opponent: null,
        details: `${topSixesLeader.sixes * 6} runs cleared over the rope`,
        date: null
      });
    }

    // 1.9 Most Centuries in Division
    const top100sLeader = [...divLeaderArr].filter(p => p.hundreds > 0).sort((a, b) => b.hundreds - a.hundreds || b.runs - a.runs)[0];
    if (top100sLeader) {
      const pDoc = userPlayerMap.get(top100sLeader.playerId) || { _id: top100sLeader.playerId, name: top100sLeader.playerName };
      const teamInfo = resolvePlayerTeam(pDoc, division, null, teamMap, teamByCodeMap, playerToTeamMap);

      battingRecords.push({
        id: 'career_most_hundreds',
        title: division === 'ipl' ? 'Most Centuries in IPL (100s)' : 'Most Career Centuries (100s)',
        category: 'Career Milestone',
        badge: '💯 TON MASTER',
        statValue: `${top100sLeader.hundreds} Century${top100sLeader.hundreds > 1 ? 's' : ''}`,
        statLabel: `${top100sLeader.runs} ${division === 'ipl' ? 'IPL' : 'Career'} Runs`,
        player: formatPlayerDisplay(pDoc, top100sLeader.playerName),
        team: teamInfo,
        opponent: null,
        details: `Most tons scored in competition`,
        date: null
      });
    }

    // ==========================================
    // 2. INDIVIDUAL BOWLING RECORDS
    // ==========================================
    const bowlingRecords: any[] = [];

    // 2.1 Best Bowling Figures in a Match
    const bestBowlingDoc = await PlayerMatchStats.findOne({
      ...matchStatsFilter,
      'bowling.wickets': { $gt: 0 }
    })
      .sort({ 'bowling.wickets': -1, 'bowling.runsConceded': 1 })
      .populate('matchId')
      .populate('playerId')
      .lean();

    if (bestBowlingDoc) {
      const pDoc = userPlayerMap.get(bestBowlingDoc.playerId?._id?.toString()) || bestBowlingDoc.playerId;
      const teamInfo = resolvePlayerTeam(pDoc, division, bestBowlingDoc.teamId, teamMap, teamByCodeMap, playerToTeamMap);
      const oppInfo = resolveMatchOpponent(bestBowlingDoc.matchId, bestBowlingDoc.teamId);
      const wkts = bestBowlingDoc.bowling?.wickets || 0;
      const rCon = bestBowlingDoc.bowling?.runsConceded || 0;
      const overs = bestBowlingDoc.bowling?.overs || 0;
      const maidens = bestBowlingDoc.bowling?.maidens || 0;
      const econ = overs > 0 ? (rCon / overs).toFixed(2) : '0.00';

      bowlingRecords.push({
        id: 'best_bowling_figures',
        title: 'Best Bowling Figures in a Match',
        category: 'Match Spell',
        badge: '🎯 LETHAL SPELL',
        statValue: `${wkts}/${rCon}`,
        statLabel: `in ${overs} Overs`,
        player: formatPlayerDisplay(pDoc, bestBowlingDoc.playerName),
        team: teamInfo,
        opponent: oppInfo,
        details: `${maidens} Maiden(s) · Econ ${econ}`,
        date: (bestBowlingDoc.matchId as any)?.date || bestBowlingDoc.createdAt
      });
    }

    // 2.2 Most Maidens in a Match
    const mostMaidensDoc = await PlayerMatchStats.findOne({
      ...matchStatsFilter,
      'bowling.maidens': { $gt: 0 }
    })
      .sort({ 'bowling.maidens': -1, 'bowling.wickets': -1 })
      .populate('matchId')
      .populate('playerId')
      .lean();

    if (mostMaidensDoc) {
      const pDoc = userPlayerMap.get(mostMaidensDoc.playerId?._id?.toString()) || mostMaidensDoc.playerId;
      const teamInfo = resolvePlayerTeam(pDoc, division, mostMaidensDoc.teamId, teamMap, teamByCodeMap, playerToTeamMap);
      const oppInfo = resolveMatchOpponent(mostMaidensDoc.matchId, mostMaidensDoc.teamId);
      const maidens = mostMaidensDoc.bowling?.maidens || 0;
      const wkts = mostMaidensDoc.bowling?.wickets || 0;
      const rCon = mostMaidensDoc.bowling?.runsConceded || 0;
      const overs = mostMaidensDoc.bowling?.overs || 0;

      bowlingRecords.push({
        id: 'most_maidens_match',
        title: 'Most Maidens in a Match',
        category: 'Bowling Control',
        badge: '🧱 THE WALL',
        statValue: `${maidens} Maiden${maidens > 1 ? 's' : ''}`,
        statLabel: `${overs} Overs Bowled`,
        player: formatPlayerDisplay(pDoc, mostMaidensDoc.playerName),
        team: teamInfo,
        opponent: oppInfo,
        details: `${wkts}/${rCon} figures`,
        date: (mostMaidensDoc.matchId as any)?.date || mostMaidensDoc.createdAt
      });
    }

    // 2.3 Division / Career Leading Wicket Taker (Purple Cap in IPL)
    const topWicketLeader = [...divLeaderArr]
      .filter(p => p.wickets > 0)
      .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0];

    if (topWicketLeader) {
      const pDoc = userPlayerMap.get(topWicketLeader.playerId) || { _id: topWicketLeader.playerId, name: topWicketLeader.playerName };
      const teamInfo = resolvePlayerTeam(pDoc, division, null, teamMap, teamByCodeMap, playerToTeamMap);
      const cOversFloat = topWicketLeader.bowlBalls > 0 ? parseFloat(`${Math.floor(topWicketLeader.bowlBalls / 6)}.${topWicketLeader.bowlBalls % 6}`) : 0;
      const cEcon = topWicketLeader.bowlBalls > 0 ? ((topWicketLeader.runsConceded / topWicketLeader.bowlBalls) * 6).toFixed(2) : '0.00';

      bowlingRecords.push({
        id: 'career_wickets_leader',
        title: division === 'ipl' ? 'IPL Leading Wicket Taker (Purple Cap)' : 'All-Time Leading Wicket Taker',
        category: division === 'ipl' ? 'IPL Purple Cap' : 'Career Hall of Fame',
        badge: division === 'ipl' ? '💜 PURPLE CAP' : '🌪️ WICKET HUNTER',
        statValue: `${topWicketLeader.wickets} Wickets`,
        statLabel: `in ${cOversFloat} Overs`,
        player: formatPlayerDisplay(pDoc, topWicketLeader.playerName),
        team: teamInfo,
        opponent: null,
        details: `Economy: ${cEcon} · Conceded ${topWicketLeader.runsConceded} runs`,
        date: null
      });
    }

    // 2.4 Best Division Economy Rate (min 4 overs in IPL / 6 overs overall)
    const minBallsReq = division === 'ipl' ? 24 : 36;
    const bestEconLeader = [...divLeaderArr]
      .filter(p => p.bowlBalls >= minBallsReq)
      .sort((a, b) => (a.runsConceded / a.bowlBalls) - (b.runsConceded / b.bowlBalls))[0];

    if (bestEconLeader) {
      const pDoc = userPlayerMap.get(bestEconLeader.playerId) || { _id: bestEconLeader.playerId, name: bestEconLeader.playerName };
      const teamInfo = resolvePlayerTeam(pDoc, division, null, teamMap, teamByCodeMap, playerToTeamMap);
      const cOversFloat = parseFloat(`${Math.floor(bestEconLeader.bowlBalls / 6)}.${bestEconLeader.bowlBalls % 6}`);
      const econVal = ((bestEconLeader.runsConceded / bestEconLeader.bowlBalls) * 6).toFixed(2);

      bowlingRecords.push({
        id: 'best_career_economy',
        title: division === 'ipl' ? 'Best IPL Economy Rate' : 'Best Career Economy Rate',
        category: 'Economy Maestro',
        badge: '🔒 TIGHT SPELL',
        statValue: `${econVal} Econ`,
        statLabel: `Min ${minBallsReq / 6} Overs Bowled`,
        player: formatPlayerDisplay(pDoc, bestEconLeader.playerName),
        team: teamInfo,
        opponent: null,
        details: `${bestEconLeader.wickets} wickets taken · ${bestEconLeader.runsConceded} runs conceded in ${cOversFloat} ov`,
        date: null
      });
    }

    // ==========================================
    // 3. TEAM & MATCH MILESTONES
    // ==========================================
    const teamRecords: any[] = [];

    // Query matches for team records
    const matchFilter: any = {};
    if (userId) matchFilter.createdBy = userId;
    if (division !== 'all' && matchingTeamIds.length > 0) {
      matchFilter.$or = [
        { teamA: { $in: matchingTeamIds } },
        { teamB: { $in: matchingTeamIds } }
      ];
    }

    const allMatches = await Match.find(matchFilter)
      .populate('teamA')
      .populate('teamB')
      .populate('mvp')
      .sort({ date: -1 })
      .lean();

    // 3.1 Highest Team Total
    let highestTotalMatch: any = null;
    let highestTotalScore = 0;
    let highestTotalTeam: any = null;
    let highestTotalOpponent: any = null;
    let highestTotalWickets = 0;
    let highestTotalOvers = 0;

    for (const m of allMatches) {
      const aRuns = Number(m.teamAScore?.runs) || 0;
      const bRuns = Number(m.teamBScore?.runs) || 0;

      if (aRuns > highestTotalScore) {
        highestTotalScore = aRuns;
        highestTotalMatch = m;
        highestTotalTeam = formatTeamInfo(m.teamA);
        highestTotalOpponent = formatTeamInfo(m.teamB);
        highestTotalWickets = Number(m.teamAScore?.wickets) || 0;
        highestTotalOvers = Number(m.teamAScore?.overs) || m.overs || 20;
      }
      if (bRuns > highestTotalScore) {
        highestTotalScore = bRuns;
        highestTotalMatch = m;
        highestTotalTeam = formatTeamInfo(m.teamB);
        highestTotalOpponent = formatTeamInfo(m.teamA);
        highestTotalWickets = Number(m.teamBScore?.wickets) || 0;
        highestTotalOvers = Number(m.teamBScore?.overs) || m.overs || 20;
      }
    }

    if (highestTotalMatch && highestTotalScore > 0) {
      const rpo = highestTotalOvers > 0 ? (highestTotalScore / highestTotalOvers).toFixed(2) : '0.00';
      teamRecords.push({
        id: 'highest_team_total',
        title: 'Highest Team Total',
        category: 'Team Dominance',
        badge: '🏰 GARGANTUAN',
        statValue: `${highestTotalScore}/${highestTotalWickets}`,
        statLabel: `in ${highestTotalOvers} Overs`,
        team: highestTotalTeam,
        opponent: highestTotalOpponent,
        details: `Run Rate: ${rpo} RPO · ${highestTotalMatch.result || 'Match Completed'}`,
        date: highestTotalMatch.date || highestTotalMatch.createdAt
      });
    }

    // 3.2 Biggest Margin of Victory (by Runs)
    let maxRunMargin = 0;
    let maxRunMarginMatch: any = null;
    let maxRunMarginTeam: any = null;
    let maxRunMarginOpp: any = null;

    // 3.3 Biggest Margin of Victory (by Wickets)
    let maxWktMargin = 0;
    let maxWktMarginMatch: any = null;
    let maxWktMarginTeam: any = null;
    let maxWktMarginOpp: any = null;

    for (const m of allMatches) {
      const resStr = (m.result || '').toLowerCase();
      // Runs match
      const runMatch = resStr.match(/won\s+by\s+(\d+)\s+runs?/i);
      if (runMatch && runMatch[1]) {
        const margin = parseInt(runMatch[1], 10);
        if (margin > maxRunMargin) {
          maxRunMargin = margin;
          maxRunMarginMatch = m;
          const aRuns = Number(m.teamAScore?.runs) || 0;
          const bRuns = Number(m.teamBScore?.runs) || 0;
          if (aRuns > bRuns) {
            maxRunMarginTeam = formatTeamInfo(m.teamA);
            maxRunMarginOpp = formatTeamInfo(m.teamB);
          } else {
            maxRunMarginTeam = formatTeamInfo(m.teamB);
            maxRunMarginOpp = formatTeamInfo(m.teamA);
          }
        }
      }

      // Wickets match
      const wktMatch = resStr.match(/won\s+by\s+(\d+)\s+wickets?/i);
      if (wktMatch && wktMatch[1]) {
        const margin = parseInt(wktMatch[1], 10);
        if (margin > maxWktMargin) {
          maxWktMargin = margin;
          maxWktMarginMatch = m;
          const aRuns = Number(m.teamAScore?.runs) || 0;
          const bRuns = Number(m.teamBScore?.runs) || 0;
          if (aRuns >= bRuns) {
            maxWktMarginTeam = formatTeamInfo(m.teamA);
            maxWktMarginOpp = formatTeamInfo(m.teamB);
          } else {
            maxWktMarginTeam = formatTeamInfo(m.teamB);
            maxWktMarginOpp = formatTeamInfo(m.teamA);
          }
        }
      }
    }

    // 3.1b Lowest Team Total (with runs > 0)
    let lowestTotalMatch: any = null;
    let lowestTotalScore = 999999;
    let lowestTotalTeam: any = null;
    let lowestTotalOpponent: any = null;
    let lowestTotalWickets = 0;
    let lowestTotalOvers = 0;

    // 3.1c Highest Successful Run Chase (match won by wickets)
    let bestChaseMatch: any = null;
    let bestChaseRuns = 0;
    let bestChaseWickets = 0;
    let bestChaseOvers = 0;
    let bestChaseTeam: any = null;
    let bestChaseOpp: any = null;

    // 3.1d Highest Match Aggregate (Both teams combined)
    let maxAggMatch: any = null;
    let maxAggRuns = 0;

    for (const m of allMatches) {
      const aRuns = Number(m.teamAScore?.runs) || 0;
      const bRuns = Number(m.teamBScore?.runs) || 0;
      const aWkts = Number(m.teamAScore?.wickets) || 0;
      const bWkts = Number(m.teamBScore?.wickets) || 0;
      const aOv = Number(m.teamAScore?.overs) || m.overs || 20;
      const bOv = Number(m.teamBScore?.overs) || m.overs || 20;

      if (aRuns > 0 && aRuns < lowestTotalScore) {
        lowestTotalScore = aRuns;
        lowestTotalMatch = m;
        lowestTotalTeam = formatTeamInfo(m.teamA);
        lowestTotalOpponent = formatTeamInfo(m.teamB);
        lowestTotalWickets = aWkts;
        lowestTotalOvers = aOv;
      }
      if (bRuns > 0 && bRuns < lowestTotalScore) {
        lowestTotalScore = bRuns;
        lowestTotalMatch = m;
        lowestTotalTeam = formatTeamInfo(m.teamB);
        lowestTotalOpponent = formatTeamInfo(m.teamA);
        lowestTotalWickets = bWkts;
        lowestTotalOvers = bOv;
      }

      if (/won\s+by\s+\d+\s+wickets?/i.test(m.result || '')) {
        const chaserIsA = aRuns >= bRuns;
        const chased = chaserIsA ? aRuns : bRuns;
        if (chased > bestChaseRuns) {
          bestChaseRuns = chased;
          bestChaseWickets = chaserIsA ? aWkts : bWkts;
          bestChaseOvers = chaserIsA ? aOv : bOv;
          bestChaseMatch = m;
          bestChaseTeam = formatTeamInfo(chaserIsA ? m.teamA : m.teamB);
          bestChaseOpp = formatTeamInfo(chaserIsA ? m.teamB : m.teamA);
        }
      }

      if (aRuns + bRuns > maxAggRuns) {
        maxAggRuns = aRuns + bRuns;
        maxAggMatch = m;
      }
    }

    if (bestChaseMatch && bestChaseRuns > 0) {
      teamRecords.push({
        id: 'highest_successful_chase',
        title: 'Highest Successful Run Chase',
        category: 'Chase Masterclass',
        badge: '🏹 RECORD CHASE',
        statValue: `${bestChaseRuns}/${bestChaseWickets}`,
        statLabel: `Chased in ${bestChaseOvers} Overs`,
        team: bestChaseTeam,
        opponent: bestChaseOpp,
        details: bestChaseMatch.result || 'Successful run chase',
        date: bestChaseMatch.date || bestChaseMatch.createdAt
      });
    }

    if (lowestTotalMatch && lowestTotalScore < 999999) {
      teamRecords.push({
        id: 'lowest_team_total',
        title: 'Lowest Team Total',
        category: 'Bowling Demolition',
        badge: '💨 LOWEST TOTAL',
        statValue: `${lowestTotalScore}/${lowestTotalWickets}`,
        statLabel: `in ${lowestTotalOvers} Overs`,
        team: lowestTotalTeam,
        opponent: lowestTotalOpponent,
        details: lowestTotalMatch.result || 'Match completed',
        date: lowestTotalMatch.date || lowestTotalMatch.createdAt
      });
    }

    if (maxAggMatch && maxAggRuns > 0) {
      teamRecords.push({
        id: 'highest_match_aggregate',
        title: 'Highest Match Aggregate (Both Teams)',
        category: 'Run-Fest Thriller',
        badge: '🔥 HIGH SCORING',
        statValue: `${maxAggRuns} Runs`,
        statLabel: `${maxAggMatch.teamAScore?.runs || 0} + ${maxAggMatch.teamBScore?.runs || 0} Combined`,
        team: formatTeamInfo(maxAggMatch.teamA),
        opponent: formatTeamInfo(maxAggMatch.teamB),
        details: maxAggMatch.result || 'High-scoring thriller',
        date: maxAggMatch.date || maxAggMatch.createdAt
      });
    }

    // 3.1e Playoff / Final Champion if recorded
    const finalMatch = (allMatches as any[]).find((m) => m.stage === 'final');
    if (finalMatch) {
      const aR = Number(finalMatch.teamAScore?.runs) || 0;
      const bR = Number(finalMatch.teamBScore?.runs) || 0;
      const aWon = aR > bR;
      teamRecords.push({
        id: 'tournament_champion',
        title: division === 'ipl' ? 'IPL Champions (Final Winner)' : 'Final Match Champion',
        category: 'Championship Glory',
        badge: '🏆 CHAMPION',
        statValue: finalMatch.result || `${aWon ? finalMatch.teamA?.shortName : finalMatch.teamB?.shortName} Champions`,
        statLabel: 'Tournament Final',
        team: formatTeamInfo(aWon ? finalMatch.teamA : finalMatch.teamB),
        opponent: formatTeamInfo(aWon ? finalMatch.teamB : finalMatch.teamA),
        details: `${finalMatch.teamA?.shortName || 'Team A'} ${aR}/${finalMatch.teamAScore?.wickets || 0} vs ${finalMatch.teamB?.shortName || 'Team B'} ${bR}/${finalMatch.teamBScore?.wickets || 0}`,
        date: finalMatch.date || finalMatch.createdAt
      });
    }

    if (maxRunMarginMatch && maxRunMargin > 0) {
      teamRecords.push({
        id: 'biggest_win_runs',
        title: 'Biggest Victory (by Runs)',
        category: 'Crushing Margin',
        badge: '🏆 CRUSHING WIN',
        statValue: `Won by ${maxRunMargin} Runs`,
        statLabel: 'Run Difference',
        team: maxRunMarginTeam,
        opponent: maxRunMarginOpp,
        details: maxRunMarginMatch.result,
        date: maxRunMarginMatch.date || maxRunMarginMatch.createdAt
      });
    }

    if (maxWktMarginMatch && maxWktMargin > 0) {
      teamRecords.push({
        id: 'biggest_win_wickets',
        title: 'Biggest Victory (by Wickets)',
        category: 'Clinical Chase',
        badge: '🏹 CLINICAL CHASE',
        statValue: `Won by ${maxWktMargin} Wickets`,
        statLabel: 'Wicket Margin',
        team: maxWktMarginTeam,
        opponent: maxWktMarginOpp,
        details: maxWktMarginMatch.result,
        date: maxWktMarginMatch.date || maxWktMarginMatch.createdAt
      });
    }

    // 3.4 Most MVPs (Player of the Match) — strictly within active division
    const recordMvpCounts = new Map<string, { count: number; player: any }>();
    for (const m of allMatches as any[]) {
      const p = m.mvp;
      if (!p?._id) continue;
      if (division === 'international' && p.nationalTeamId && p.nationalTeamId !== 'INT_IND') {
        continue;
      }
      const pIdStr = p._id.toString();
      const cur = recordMvpCounts.get(pIdStr) || { count: 0, player: p };
      cur.count++;
      recordMvpCounts.set(pIdStr, cur);
    }

    const topRecordMvp = Array.from(recordMvpCounts.values()).sort((a, b) => b.count - a.count)[0];
    if (topRecordMvp) {
      const pDoc = topRecordMvp.player;
      const teamInfo = resolvePlayerTeam(pDoc, division, null, teamMap, teamByCodeMap, playerToTeamMap);

      teamRecords.push({
        id: 'most_mvp_awards',
        title: 'Most Player of the Match Awards',
        category: 'Hall of Fame MVP',
        badge: '⭐ GOLDEN MVP',
        statValue: `${topRecordMvp.count} MVPs Won`,
        statLabel: division === 'ipl' ? 'IPL Match Awards' : division === 'international' ? 'International Match Awards' : 'Match Awards',
        player: formatPlayerDisplay(pDoc, pDoc.name),
        team: teamInfo,
        opponent: null,
        details: division === 'all' ? 'Most decisive match winner in history' : `Most MVPs in ${division.toUpperCase()} matches`,
        date: null
      });
    } else if (division === 'all') {
      const mostMvpsCareerDoc = await CareerStats.findOne({
        ...(userPlayerIds.length > 0 ? { playerId: { $in: userPlayerIds } } : {}),
        mvps: { $gt: 0 }
      })
        .sort({ mvps: -1, 'batting.runs': -1 })
        .populate('playerId')
        .lean();

      if (mostMvpsCareerDoc) {
        const pDoc = mostMvpsCareerDoc.playerId;
        const teamInfo = resolvePlayerTeam(pDoc, division, null, teamMap, teamByCodeMap, playerToTeamMap);
        const totalMvps = mostMvpsCareerDoc.mvps || 0;

        teamRecords.push({
          id: 'most_mvp_awards',
          title: 'Most Player of the Match Awards',
          category: 'Hall of Fame MVP',
          badge: '⭐ GOLDEN MVP',
          statValue: `${totalMvps} MVPs Won`,
          statLabel: 'Match Awards',
          player: formatPlayerDisplay(pDoc, (mostMvpsCareerDoc as any).playerName),
          team: teamInfo,
          opponent: null,
          details: `Most decisive match winner in history`,
          date: null
        });
      }
    }

    // 4. Fielding Records
    const fieldingRecords: any[] = [];

    const topCatchesLeader = [...divLeaderArr].filter(p => p.catches > 0).sort((a, b) => b.catches - a.catches)[0];

    if (topCatchesLeader) {
      const pDoc = userPlayerMap.get(topCatchesLeader.playerId) || { _id: topCatchesLeader.playerId, name: topCatchesLeader.playerName };
      const teamInfo = resolvePlayerTeam(pDoc, division, null, teamMap, teamByCodeMap, playerToTeamMap);

      fieldingRecords.push({
        id: 'most_catches_career',
        title: division === 'ipl' ? 'Most Catches in IPL' : 'Most Catches in Career',
        category: 'Fielding Master',
        badge: '🧤 GOLDEN GLOVES',
        statValue: `${topCatchesLeader.catches} Catches`,
        statLabel: `${topCatchesLeader.matches} Matches`,
        player: formatPlayerDisplay(pDoc, topCatchesLeader.playerName),
        team: teamInfo,
        opponent: null,
        details: `${topCatchesLeader.catches} catches taken in ${topCatchesLeader.matches} matches`,
        date: null
      });
    }

    const mostCatchesMatchDoc = await PlayerMatchStats.findOne({
      ...matchStatsFilter,
      'fielding.catches': { $gt: 0 }
    })
      .sort({ 'fielding.catches': -1, date: -1 })
      .populate('playerId')
      .populate('matchId')
      .populate('playerId')
      .populate('teamId')
      .lean();

    if (mostCatchesMatchDoc) {
      const pDoc = mostCatchesMatchDoc.playerId;
      const tDoc = mostCatchesMatchDoc.teamId;
      const teamInfo = formatTeamInfo(tDoc) || resolvePlayerTeam(pDoc, division, null, teamMap, teamByCodeMap, playerToTeamMap);
      const oppInfo = resolveMatchOpponent(mostCatchesMatchDoc.matchId, (tDoc as any)?._id || tDoc);
      const catchesNum = (mostCatchesMatchDoc as any).fielding?.catches || 0;

      fieldingRecords.push({
        id: 'most_catches_match',
        title: 'Most Catches in an Innings',
        category: 'Innings Fielding',
        badge: '⚡ SHARP REFLEXES',
        statValue: `${catchesNum} Catches`,
        statLabel: 'Innings Catches',
        player: formatPlayerDisplay(pDoc, (mostCatchesMatchDoc as any).playerName),
        team: teamInfo,
        opponent: oppInfo,
        details: `Sensational catching display in a single game`,
        date: (mostCatchesMatchDoc as any).date || null
      });
    }

    const topRunOutsLeader = [...divLeaderArr].filter(p => p.runOuts > 0).sort((a, b) => b.runOuts - a.runOuts)[0];

    if (topRunOutsLeader) {
      const pDoc = userPlayerMap.get(topRunOutsLeader.playerId) || { _id: topRunOutsLeader.playerId, name: topRunOutsLeader.playerName };
      const teamInfo = resolvePlayerTeam(pDoc, division, null, teamMap, teamByCodeMap, playerToTeamMap);

      fieldingRecords.push({
        id: 'most_runouts_career',
        title: division === 'ipl' ? 'Most Run Outs in IPL' : 'Most Run Outs in Career',
        category: 'Direct Hit Specialist',
        badge: '🎯 DIRECT HIT',
        statValue: `${topRunOutsLeader.runOuts} Run Outs`,
        statLabel: 'Direct Hits',
        player: formatPlayerDisplay(pDoc, topRunOutsLeader.playerName),
        team: teamInfo,
        opponent: null,
        details: `Deadly fielding accuracy across ${topRunOutsLeader.matches} matches`,
        date: null
      });
    }

    const responsePayload = {
      success: true,
      data: {
        division,
        rankings: rankingRecords,
        batting: battingRecords,
        bowling: bowlingRecords,
        fielding: fieldingRecords,
        team: teamRecords
      }
    };
    cacheManager.set(cacheKey, responsePayload, 5 * 60 * 1000);
    res.json(responsePayload);
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getPlayerRankings = async (req: Request, res: Response): Promise<void> => {
  try {
    const format = (req.query.format as 'T20' | 'ODI' | 'Test') || 'T20';
    const category = (req.query.category as 'batters' | 'bowlers' | 'all-rounders' | 'all') || 'all';
    const scope = (req.query.scope as 'career' | 'tournament') || 'career';
    const tournamentId = req.query.tournamentId as string;
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 5;
    const asOfDate = req.query.asOfDate as string;
    const startDate = req.query.startDate as string;
    const window = (req.query.window as 'recent' | 'all') || 'recent';
    const userId = (req as any).user?._id;

    const cacheKey = `rankings_${format}_${category}_${scope}_${tournamentId || ''}_${limit}_${asOfDate || ''}_${startDate || ''}_${window}_${userId || 'anon'}`;
    const cached = cacheManager.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const ratingService = new RatingService();
    const rankings = await ratingService.getRankings({
      format,
      category,
      scope,
      tournamentId,
      userId,
      limit,
      asOfDate,
      startDate,
      window,
    });

    const responsePayload = {
      success: true,
      data: rankings,
    };
    cacheManager.set(cacheKey, responsePayload, 5 * 60 * 1000);
    res.json(responsePayload);
  } catch (error: any) {
    console.error('Error fetching player rankings:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to fetch player rankings' });
  }
};

export const getPlayerNameMappings = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?._id;
    const mappingType = req.query.type === 'team' ? 'team' : req.query.type === 'player' ? 'player' : undefined;
    const { NameMappingService } = await import('../services/NameMappingService');
    const service = new NameMappingService();
    const { entries } = await service.getMergedMappings(userId, mappingType);
    res.json({
      success: true,
      data: entries,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to load name mappings' });
  }
};

export const upsertPlayerNameMapping = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?._id;
    const mappingType: 'player' | 'team' = req.body.mappingType === 'team' ? 'team' : 'player';
    const rawSource = String(req.body.sourceName || req.body.rawSourceName || '').trim();
    const targetName = String(req.body.targetName || '').trim();
    const teamTag = String(req.body.teamTag || (mappingType === 'team' ? 'Team' : 'Custom')).trim();

    if (!rawSource || !targetName) {
      res.status(400).json({ success: false, message: 'Both sourceName (left) and targetName (right) are required.' });
      return;
    }

    const { NameMappingService } = await import('../services/NameMappingService');
    const { PlayerNameMapping } = await import('../models/PlayerNameMapping');
    const normalizedSource = NameMappingService.normalizeKey(rawSource);

    const saved = await PlayerNameMapping.findOneAndUpdate(
      { mappingType, sourceName: normalizedSource, createdBy: userId || null },
      {
        $set: {
          mappingType,
          sourceName: normalizedSource,
          rawSourceName: rawSource,
          targetName,
          teamTag,
          isActive: true,
          createdBy: userId || null,
        },
      },
      { upsert: true, new: true }
    );

    res.json({
      success: true,
      message: `Mapping saved: ${rawSource} -> ${targetName}`,
      data: saved,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to save name mapping' });
  }
};

export const bulkUpsertPlayerNameMappings = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?._id;
    const items = Array.isArray(req.body.mappings) ? req.body.mappings : [];
    const defaultType: 'player' | 'team' = req.body.mappingType === 'team' ? 'team' : 'player';
    if (items.length === 0) {
      res.status(400).json({ success: false, message: 'mappings array is required.' });
      return;
    }

    const { NameMappingService } = await import('../services/NameMappingService');
    const { PlayerNameMapping } = await import('../models/PlayerNameMapping');

    let savedCount = 0;
    for (const item of items) {
      const mappingType: 'player' | 'team' = item.mappingType === 'team' ? 'team' : defaultType;
      const rawSource = String(item.sourceName || item.rawSourceName || '').trim();
      const targetName = String(item.targetName || '').trim();
      const teamTag = String(item.teamTag || req.body.teamTag || (mappingType === 'team' ? 'Team' : 'Custom')).trim();
      if (!rawSource || !targetName) continue;

      const normalizedSource = NameMappingService.normalizeKey(rawSource);
      await PlayerNameMapping.findOneAndUpdate(
        { mappingType, sourceName: normalizedSource, createdBy: userId || null },
        {
          $set: {
            mappingType,
            sourceName: normalizedSource,
            rawSourceName: rawSource,
            targetName,
            teamTag,
            isActive: true,
            createdBy: userId || null,
          },
        },
        { upsert: true }
      );
      savedCount++;
    }

    const service = new NameMappingService();
    const { entries } = await service.getMergedMappings(userId);
    res.json({
      success: true,
      message: `${savedCount} name mappings saved.`,
      data: entries,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to save bulk mappings' });
  }
};

export const deletePlayerNameMapping = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?._id;
    const { id } = req.params;
    const { PlayerNameMapping } = await import('../models/PlayerNameMapping');

    const doc = await PlayerNameMapping.findById(id);
    if (!doc) {
      res.status(404).json({ success: false, message: 'Mapping not found' });
      return;
    }

    if (doc.createdBy && userId && doc.createdBy.toString() !== userId.toString()) {
      res.status(403).json({ success: false, message: 'Not authorized to delete this mapping' });
      return;
    }

    await PlayerNameMapping.deleteOne({ _id: id });
    res.json({ success: true, message: 'Mapping removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to delete mapping' });
  }
};

export const applyNameMappingsToExistingData = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?._id;
    const { NameMappingService, syncCskSquadTeamAssignments } = await import('../services/NameMappingService');
    const { Player } = await import('../models/Player');
    const { PlayerMatchStats } = await import('../models/PlayerMatchStats');
    const { CareerStats } = await import('../models/CareerStats');
    const { StatsService } = await import('../services/StatsService');

    const service = new NameMappingService();
    const { lookup } = await service.getMergedMappings(userId);

    const playerQuery: any = userId ? { createdBy: userId } : {};
    const players = await Player.find(playerQuery);
    const statsService = new StatsService();

    let renamedCount = 0;
    let mergedCount = 0;

    for (const p of players) {
      const targetName = service.resolveName(p.name, lookup);
      if (targetName === p.name) continue;

      const escapedTarget = targetName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const existingTarget = await Player.findOne({
        _id: { $ne: p._id },
        ...(userId ? { createdBy: userId } : {}),
        $or: [
          { name: { $regex: new RegExp(`^${escapedTarget}$`, 'i') } },
          { fullName: { $regex: new RegExp(`^${escapedTarget}$`, 'i') } },
        ],
      });

      if (existingTarget) {
        if (existingTarget.name !== targetName && existingTarget.fullName?.toLowerCase() === targetName.toLowerCase()) {
          if ((existingTarget as any).role === 'all-rounder') existingTarget.role = 'allrounder';
          existingTarget.name = targetName;
          if (!existingTarget.aliases.includes(targetName)) existingTarget.aliases.push(targetName);
          await existingTarget.save();
          await CareerStats.updateMany({ playerId: existingTarget._id }, { $set: { playerName: targetName } });
        }
        // Reassign match stats, team rosters & MVP links from old fake-named player to real player
        await PlayerMatchStats.updateMany(
          { playerId: p._id },
          { $set: { playerId: existingTarget._id, playerName: existingTarget.name } }
        );
        const { Team } = await import('../models/Team');
        await Team.updateMany({ players: p._id }, { $addToSet: { players: existingTarget._id } });
        await Team.updateMany({ players: p._id }, { $pull: { players: p._id } });
        const { Match } = await import('../models/Match');
        await Match.updateMany({ mvp: p._id }, { $set: { mvp: existingTarget._id } });
        await CareerStats.deleteMany({ playerId: p._id });
        await Player.deleteOne({ _id: p._id });
        await statsService.recalculatePlayerCareer(existingTarget._id as any);
        mergedCount++;
      } else {
        if ((p as any).role === 'all-rounder') p.role = 'allrounder';
        p.name = targetName;
        if (!p.fullName) p.fullName = targetName;
        if (!p.aliases.includes(targetName)) p.aliases.push(targetName);
        await p.save();
        await PlayerMatchStats.updateMany({ playerId: p._id }, { $set: { playerName: targetName } });
        await CareerStats.updateMany({ playerId: p._id }, { $set: { playerName: targetName } });
        renamedCount++;
      }
    }

    const cskSync = await syncCskSquadTeamAssignments(userId);
    cacheManager.invalidateAllStats();
    res.json({
      success: true,
      message: `Applied mappings to existing records: ${renamedCount} renamed, ${mergedCount} merged, ${cskSync.updatedPlayers} CSK logos updated.`,
      data: { renamedCount, mergedCount },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to apply mappings' });
  }
};


