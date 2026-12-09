import { Request, Response } from 'express';
import { Types } from 'mongoose';
import { TeamRepository } from '../repositories/TeamRepository';
import { TeamMatchingService } from '../services/TeamMatchingService';
import { Team } from '../models/Team';
import { Match } from '../models/Match';
import { PointsTable } from '../models/PointsTable';
import { Tournament } from '../models/Tournament';
import '../models/Venue';
import { RatingService } from '../services/RatingService';

const teamRepository = new TeamRepository();
const teamMatchingService = new TeamMatchingService();

export const createTeam = async (req: Request, res: Response): Promise<void> => {
  const {
    name,
    officialName,
    displayName,
    shortName,
    abbreviation,
    aliases,
    teamType,
    country,
    league,
    logo,
    logoUrl,
    teamId
  } = req.body;
  const userId = (req as any).user?._id;

  try {
    const finalName = officialName || displayName || name;
    const teamExists = await teamRepository.findByName(finalName, undefined, userId);
    if (teamExists) {
      res.status(400).json({ success: false, message: 'Team with this name already exists' });
      return;
    }

    const team = await teamRepository.create({
      teamId: teamId || abbreviation || finalName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8),
      officialName: officialName || finalName,
      displayName: displayName || finalName,
      shortName: shortName || finalName,
      abbreviation: abbreviation || '',
      aliases: Array.isArray(aliases) ? aliases.map((a: string) => a.toLowerCase().trim()) : [],
      teamType: teamType || 'other',
      country: country || '',
      league: league || '',
      logo: logo || logoUrl || '',
      logoUrl: logoUrl || logo || '',
      isActive: true,
      name: finalName,
      createdBy: userId
    });

    res.status(201).json({
      success: true,
      data: team
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getTeams = async (req: Request, res: Response): Promise<void> => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  const search = (req.query.search as string || '').trim();
  const teamType = req.query.teamType as string;
  const league = req.query.league as string;
  const country = req.query.country as string;
  const isActive = req.query.isActive as string;
  const userId = (req as any).user?._id;

  try {
    const query: any = {};
    if (userId) {
      query.createdBy = userId;
    }

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { officialName: { $regex: search, $options: 'i' } },
        { displayName: { $regex: search, $options: 'i' } },
        { shortName: { $regex: search, $options: 'i' } },
        { abbreviation: { $regex: search, $options: 'i' } },
        { teamId: { $regex: search, $options: 'i' } },
        { aliases: { $regex: search, $options: 'i' } },
      ];
    }

    if (teamType) query.teamType = teamType;
    if (league) query.league = { $regex: league, $options: 'i' };
    if (country) query.country = { $regex: country, $options: 'i' };
    if (isActive !== undefined) query.isActive = isActive === 'true';

    const total = await teamRepository.count(query);
    const teams = await teamRepository.find(query, {
      page,
      limit,
      sort: { displayName: 1, name: 1 }
    });

    res.json({
      success: true,
      data: teams,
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

export const getTeamById = async (req: Request, res: Response): Promise<void> => {
  try {
    const team = await teamRepository.findById(req.params.id, 'players');
    if (!team) {
      res.status(404).json({ success: false, message: 'Team not found' });
      return;
    }

    res.json({
      success: true,
      data: team
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getTeamByTeamId = async (req: Request, res: Response): Promise<void> => {
  try {
    const team = await teamRepository.findByTeamId(req.params.teamId);
    if (!team) {
      res.status(404).json({ success: false, message: `Team with teamId '${req.params.teamId}' not found` });
      return;
    }

    res.json({
      success: true,
      data: team
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const resolveTeam = async (req: Request, res: Response): Promise<void> => {
  try {
    const { teamName, leagueContext } = req.body;
    const userId = (req as any).user?._id;
    if (!teamName) {
      res.status(400).json({ success: false, message: 'teamName is required for resolution' });
      return;
    }

    const resolution = await teamMatchingService.resolveTeamMaster(
      teamName,
      leagueContext ? { league: leagueContext } : undefined,
      undefined,
      userId
    );

    res.json({
      success: true,
      data: resolution
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const bulkImportTeams = async (req: Request, res: Response): Promise<void> => {
  try {
    const { teams } = req.body;
    if (!Array.isArray(teams) || teams.length === 0) {
      res.status(400).json({ success: false, message: 'teams must be a non-empty array' });
      return;
    }

    const imported: any[] = [];
    const errors: any[] = [];

    for (let i = 0; i < teams.length; i++) {
      const item = teams[i];
      try {
        const official = item.officialName || item.name;
        const display = item.displayName || item.shortName || official;
        const abbr = item.abbreviation || item.shortName || '';
        const tId = item.teamId || abbr || official.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

        const upsertData = {
          teamId: tId,
          officialName: official,
          displayName: display,
          shortName: item.shortName || display,
          abbreviation: abbr,
          aliases: Array.isArray(item.aliases) ? item.aliases : [],
          teamType: item.teamType || 'other',
          country: item.country || '',
          league: item.league || '',
          logo: item.logo || item.logoUrl || '',
          logoUrl: item.logoUrl || item.logo || '',
          isActive: item.isActive !== undefined ? item.isActive : true,
          name: official
        };

        const doc = await teamRepository.upsertMasterTeam(upsertData);
        imported.push({ teamId: doc.teamId, name: doc.name, id: doc._id });
      } catch (err: any) {
        errors.push({ index: i, item, error: err.message });
      }
    }

    res.status(201).json({
      success: true,
      message: `Bulk imported ${imported.length} Team Master records successfully`,
      data: {
        totalReceived: teams.length,
        importedCount: imported.length,
        errorCount: errors.length,
        imported,
        errors: errors.length > 0 ? errors : undefined
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getTeamHeadToHead = async (req: Request, res: Response): Promise<void> => {
  try {
    const targetParam = (req.params.id || 'india').trim();
    const formatFilter = ((req.query.format as string) || 'all').toLowerCase().trim();

    // Resolve target team (e.g. India)
    let team: any = null;
    if (targetParam.toLowerCase() === 'india') {
      team = await Team.findOne({
        $or: [
          { name: { $regex: '^india$', $options: 'i' } },
          { shortName: { $regex: '^ind$', $options: 'i' } },
          { teamId: 'INT_IND' }
        ]
      }).lean();
    } else if (Types.ObjectId.isValid(targetParam)) {
      team = await Team.findById(targetParam).lean();
    } else {
      team = await Team.findOne({
        $or: [
          { teamId: targetParam },
          { name: { $regex: `^${targetParam}$`, $options: 'i' } },
          { shortName: { $regex: `^${targetParam}$`, $options: 'i' } }
        ]
      }).lean();
    }

    if (!team) {
      res.status(404).json({ success: false, message: 'Team not found' });
      return;
    }

    // Find all matches for this team
    const allMatches = await Match.find({
      $or: [
        { teamA: team._id },
        { teamB: team._id }
      ]
    }).populate('teamA teamB venueId').sort({ date: -1 }).lean();

    // Filter by format if requested
    const matches = allMatches.filter(m => {
      if (formatFilter === 'all') return true;
      const detected = RatingService.detectMatchFormat({ format: m.format, overs: m.overs }).toLowerCase();
      return detected === formatFilter;
    });

    const oppMap = new Map<string, any>();
    let totalPlayed = 0;
    let totalWon = 0;
    let totalLost = 0;
    let totalTied = 0;
    let totalNoResult = 0;

    for (const m of matches) {
      const isTeamA = (m.teamA as any)?._id?.toString() === team._id.toString();
      const opp = (isTeamA ? m.teamB : m.teamA) as any;
      if (!opp) continue;

      const oppId = (opp._id || opp).toString();
      const oppName = opp.name || opp.displayName || 'Unknown';

      if (!oppMap.has(oppId)) {
        oppMap.set(oppId, {
          opponentId: oppId,
          opponentName: oppName,
          opponentShortName: opp.shortName || opp.abbreviation || oppName.slice(0, 3).toUpperCase(),
          opponentLogo: opp.logo || opp.logoUrl || '',
          teamId: opp.teamId || '',
          played: 0,
          won: 0,
          lost: 0,
          tied: 0,
          noResult: 0,
          points: 0,
          runsScored: 0,
          runsConceded: 0,
          recentMatches: []
        });
      }

      const data = oppMap.get(oppId);
      data.played++;
      totalPlayed++;

      const myScore = isTeamA ? m.teamAScore : m.teamBScore;
      const oppScore = isTeamA ? m.teamBScore : m.teamAScore;

      if (myScore?.runs) data.runsScored += myScore.runs;
      if (oppScore?.runs) data.runsConceded += oppScore.runs;

      const resText = (m.result || '').toLowerCase();
      const myName = (team.name || '').toLowerCase();
      const myShort = (team.shortName || '').toLowerCase();
      const oppNameClean = oppName.toLowerCase();

      const teamWon = resText.includes(myName + ' won') ||
                      resText.includes(myShort + ' won') ||
                      (resText.includes('won by') && (resText.includes(myName) || resText.includes(myShort)));

      const oppWon = resText.includes(oppNameClean + ' won') ||
                     (resText.includes('won by') && resText.includes(oppNameClean));

      if (teamWon) {
        data.won++;
        data.points += 2;
        totalWon++;
      } else if (oppWon) {
        data.lost++;
        totalLost++;
      } else if (resText.includes('tie') || resText.includes('tied')) {
        data.tied++;
        data.points += 1;
        totalTied++;
      } else {
        data.noResult++;
        data.points += 1;
        totalNoResult++;
      }

      if (data.recentMatches.length < 5) {
        data.recentMatches.push({
          matchId: m._id,
          date: m.date,
          format: m.format || (Number(m.overs) <= 20 ? 'T20' : 'ODI'),
          result: m.result,
          teamScore: myScore ? `${myScore.runs}/${myScore.wickets ?? '-'}${myScore.overs ? ` (${myScore.overs} ov)` : ''}` : '-',
          opponentScore: oppScore ? `${oppScore.runs}/${oppScore.wickets ?? '-'}${oppScore.overs ? ` (${oppScore.overs} ov)` : ''}` : '-'
        });
      }
    }

    const opponents = Array.from(oppMap.values()).map(item => ({
      ...item,
      winPercentage: item.played > 0 ? ((item.won / item.played) * 100).toFixed(1) : '0.0'
    })).sort((a, b) => b.points - a.points || b.won - a.won || b.played - a.played);

    const overallWinPercentage = totalPlayed > 0 ? ((totalWon / totalPlayed) * 100).toFixed(1) + '%' : '0.0%';

    res.json({
      success: true,
      data: {
        team: {
          _id: team._id,
          name: team.name,
          shortName: team.shortName,
          teamId: team.teamId,
          logo: team.logo || team.logoUrl
        },
        summary: {
          totalPlayed,
          totalWon,
          totalLost,
          totalTied,
          totalNoResult,
          overallWinPercentage
        },
        format: formatFilter,
        opponents
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const triggerAutoUpdate = async (_req: Request, res: Response): Promise<void> => {
  try {
    const { AutoUpdateService } = await import('../services/AutoUpdateService');
    const result = await AutoUpdateService.getInstance().performFullStatsUpdate();
    res.json({
      success: true,
      message: 'Automatic stats update completed successfully',
      data: result,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getAutoUpdateStatus = async (_req: Request, res: Response): Promise<void> => {
  try {
    const { AutoUpdateService } = await import('../services/AutoUpdateService');
    const status = AutoUpdateService.getInstance().getStatus();
    res.json({
      success: true,
      data: status,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const toBalls = (overs: number): number => {
  const num = Number(overs) || 0;
  const full = Math.floor(num);
  const rem = Math.round((num - full) * 10);
  return full * 6 + rem;
};

const toOvers = (balls: number): number => {
  if (!balls || balls <= 0) return 0;
  const full = Math.floor(balls / 6);
  const rem = balls % 6;
  return parseFloat(`${full}.${rem}`);
};

const doesIplResultMatchTeam = (resultLower: string, team: any): boolean => {
  if (!resultLower || !team) return false;
  const candidates = [
    team.name,
    team.officialName,
    team.displayName,
    team.shortName,
    team.abbreviation,
    ...(Array.isArray(team.aliases) ? team.aliases : []),
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim().toLowerCase());

  const wonMatch = resultLower.match(/^(.+?)\s+(?:won|beat)\b/);
  const winnerPortion = wonMatch ? wonMatch[1].trim() : resultLower;

  for (const alias of candidates) {
    if (winnerPortion === alias) return true;
    if (wonMatch && winnerPortion.includes(alias) && alias.length >= 2) return true;
  }

  for (const alias of candidates) {
    if (alias.length >= 3 && resultLower.includes(`${alias} won`)) return true;
    if (alias.length >= 3 && resultLower.includes(alias)) return true;
  }
  return false;
};

const computeStandingsForTeams = (teams: any[], matches: any[]) => {
  return teams
    .map((team) => {
      const teamObjId = team._id.toString();
      const teamMasterCode = (team.teamId || '').toUpperCase();
      const matchesTeamRef = (ref: any) => {
        if (!ref) return false;
        const rId = ref._id?.toString() || ref.toString();
        if (rId === teamObjId) return true;
        if (teamMasterCode && ref.teamId && String(ref.teamId).toUpperCase() === teamMasterCode) return true;
        return false;
      };
      const teamMatches = matches.filter((m) => matchesTeamRef(m.teamA) || matchesTeamRef(m.teamB));

      let played = 0;
      let won = 0;
      let lost = 0;
      let tied = 0;
      let points = 0;
      let totalRunsScored = 0;
      let totalOversFaced = 0;
      let totalRunsConceded = 0;
      let totalOversBowled = 0;

      for (const m of teamMatches) {
        played++;
        const isTeamA = matchesTeamRef(m.teamA);
        const oppTeam = isTeamA ? m.teamB : m.teamA;
        const resultText = (m.result || '').toLowerCase();

        const teamWon = doesIplResultMatchTeam(resultText, team);
        const oppWon = doesIplResultMatchTeam(resultText, oppTeam);

        if (
          resultText.includes('tie') ||
          resultText.includes('draw') ||
          resultText.includes('no result') ||
          resultText.includes('abandoned')
        ) {
          tied++;
          points += 1;
        } else if (teamWon && !oppWon) {
          won++;
          points += 2;
        } else if (oppWon && !teamWon) {
          lost++;
        } else {
          const myRuns = isTeamA ? (m.teamAScore?.runs || 0) : (m.teamBScore?.runs || 0);
          const oppRuns = isTeamA ? (m.teamBScore?.runs || 0) : (m.teamAScore?.runs || 0);
          if (myRuns > oppRuns) {
            won++;
            points += 2;
          } else if (oppRuns > myRuns) {
            lost++;
          } else if (myRuns === oppRuns && myRuns > 0) {
            tied++;
            points += 1;
          } else {
            lost++;
          }
        }

        const oversLimit = Number(m.overs) || 20;
        const aRuns = Number(m.teamAScore?.runs) || 0;
        const aWkts = Number(m.teamAScore?.wickets) || 0;
        const aOvers = Number(m.teamAScore?.overs) || 0;
        const bRuns = Number(m.teamBScore?.runs) || 0;
        const bWkts = Number(m.teamBScore?.wickets) || 0;
        const bOvers = Number(m.teamBScore?.overs) || 0;

        if (isTeamA) {
          totalRunsScored += aRuns;
          const facedBalls = aWkts >= 10 ? oversLimit * 6 : toBalls(aOvers);
          totalOversFaced += (facedBalls > 0 ? facedBalls : oversLimit * 6) / 6;

          totalRunsConceded += bRuns;
          const bowledBalls = bWkts >= 10 ? oversLimit * 6 : toBalls(bOvers);
          totalOversBowled += (bowledBalls > 0 ? bowledBalls : oversLimit * 6) / 6;
        } else {
          totalRunsScored += bRuns;
          const facedBalls = bWkts >= 10 ? oversLimit * 6 : toBalls(bOvers);
          totalOversFaced += (facedBalls > 0 ? facedBalls : oversLimit * 6) / 6;

          totalRunsConceded += aRuns;
          const bowledBalls = aWkts >= 10 ? oversLimit * 6 : toBalls(aOvers);
          totalOversBowled += (bowledBalls > 0 ? bowledBalls : oversLimit * 6) / 6;
        }
      }

      const batRate = totalOversFaced > 0 ? totalRunsScored / totalOversFaced : 0;
      const bowlRate = totalOversBowled > 0 ? totalRunsConceded / totalOversBowled : 0;
      const nrr = played > 0 ? parseFloat((batRate - bowlRate).toFixed(3)) : 0;

      return {
        team: {
          _id: team._id,
          teamId: team.teamId,
          name: team.name,
          shortName: team.shortName || team.abbreviation || team.name,
          abbreviation: team.abbreviation || team.shortName || '',
          logo: team.logoUrl || team.logo || '',
        },
        played,
        won,
        lost,
        tied,
        nrr,
        points,
        totalRunsScored,
        totalOversFaced: parseFloat(totalOversFaced.toFixed(4)),
        totalRunsConceded,
        totalOversBowled: parseFloat(totalOversBowled.toFixed(4)),
      };
    })
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.nrr !== a.nrr) return b.nrr - a.nrr;
      if (b.won !== a.won) return b.won - a.won;
      if (a.team.teamId === 'IPL_CSK' && b.team.teamId !== 'IPL_CSK') return -1;
      if (b.team.teamId === 'IPL_CSK' && a.team.teamId !== 'IPL_CSK') return 1;
      return (a.team.name || '').localeCompare(b.team.name || '');
    });
};

const determineMatchWinnerSide = (m: any): 'teamA' | 'teamB' | 'tie' | null => {
  const resultText = (m.result || '').toLowerCase();
  if (
    resultText.includes('tie') ||
    resultText.includes('draw') ||
    resultText.includes('no result') ||
    resultText.includes('abandoned')
  ) {
    return 'tie';
  }
  const aWon = doesIplResultMatchTeam(resultText, m.teamA);
  const bWon = doesIplResultMatchTeam(resultText, m.teamB);
  if (aWon && !bWon) return 'teamA';
  if (bWon && !aWon) return 'teamB';
  const rA = Number(m.teamAScore?.runs) || 0;
  const rB = Number(m.teamBScore?.runs) || 0;
  if (rA > rB) return 'teamA';
  if (rB > rA) return 'teamB';
  if (rA === rB && rA > 0) return 'tie';
  return null;
};

const buildIplOverviewData = async (userId?: any, tournamentId?: string) => {
  const ownerFilter = userId
    ? { $or: [{ createdBy: userId }, { createdBy: null }, { createdBy: { $exists: false } }] }
    : {};

  const rawIplTeams = await Team.find({
    ...ownerFilter,
    $or: [{ league: /^ipl$/i }, { teamId: /^IPL_/i }],
  })
    .sort({ name: 1 })
    .lean();

  const dedupMap = new Map<string, any>();
  const teamShortByObjectId = new Map<string, string>();
  for (const t of rawIplTeams) {
    teamShortByObjectId.set(t._id.toString(), t.shortName || t.abbreviation || t.name || 'IPL');
    const key = (t.teamId || t.name || '').toUpperCase().trim();
    const existing = dedupMap.get(key);
    if (!existing || (!existing.createdBy && t.createdBy)) {
      dedupMap.set(key, t);
    }
  }

  const iplTeams = Array.from(dedupMap.values()).sort((a, b) => {
    if (a.teamId === 'IPL_CSK') return -1;
    if (b.teamId === 'IPL_CSK') return 1;
    return (a.name || '').localeCompare(b.name || '');
  });

  const allIplObjectIds = rawIplTeams.map((t) => t._id);

  const matchFilter: any = {
    $or: [{ teamA: { $in: allIplObjectIds } }, { teamB: { $in: allIplObjectIds } }],
  };
  if (userId) {
    matchFilter.createdBy = new Types.ObjectId(String(userId));
  }
  if (tournamentId && Types.ObjectId.isValid(tournamentId)) {
    matchFilter.tournamentId = new Types.ObjectId(tournamentId);
  }

  const matches = await Match.find(matchFilter)
    .populate('teamA teamB venueId mvp tournamentId')
    .sort({ date: -1 })
    .lean();

  const leagueMatchesOnly = matches.filter((m: any) => !m.stage || m.stage === 'league');
  const standingsMatches = leagueMatchesOnly.length > 0 ? leagueMatchesOnly : matches;
  let pointsTable = computeStandingsForTeams(iplTeams, standingsMatches);

  let resolvedTournamentId: Types.ObjectId | null =
    tournamentId && Types.ObjectId.isValid(tournamentId) ? new Types.ObjectId(tournamentId) : null;
  if (!resolvedTournamentId) {
    const activeIplTourney = await Tournament.findOne({ name: /ipl/i }).sort({ startDate: -1, createdAt: -1 }).lean();
    if (activeIplTourney?._id) {
      resolvedTournamentId = new Types.ObjectId(String(activeIplTourney._id));
    }
  }

  if (resolvedTournamentId) {
    const overrideRows = await PointsTable.find({
      tournamentId: resolvedTournamentId,
      isManualOverride: true,
    })
      .populate('teamId')
      .lean();

    if (overrideRows.length > 0) {
      const overrideByTeamId = new Map<string, any>();
      const overrideByTeamCode = new Map<string, any>();
      for (const row of overrideRows as any[]) {
        const tDoc = row.teamId;
        const tidStr = tDoc?._id?.toString() || row.teamId?.toString();
        if (tidStr) overrideByTeamId.set(tidStr, row);
        if (tDoc?.teamId) overrideByTeamCode.set(String(tDoc.teamId).toUpperCase(), row);
      }

      pointsTable = pointsTable
        .map((existingRow) => {
          const idKey = existingRow.team._id.toString();
          const codeKey = String(existingRow.team.teamId || '').toUpperCase();
          const ov = overrideByTeamId.get(idKey) || (codeKey ? overrideByTeamCode.get(codeKey) : undefined);
          if (!ov) return existingRow;
          return {
            ...existingRow,
            played: Number(ov.played) || 0,
            won: Number(ov.won) || 0,
            lost: Number(ov.lost) || 0,
            tied: Number(ov.tied) || 0,
            nrr: Number(ov.nrr) || 0,
            points: Number(ov.points) || 0,
          };
        })
        .sort((a, b) => {
          if (b.points !== a.points) return b.points - a.points;
          if (b.nrr !== a.nrr) return b.nrr - a.nrr;
          if (b.won !== a.won) return b.won - a.won;
          if (a.team.teamId === 'IPL_CSK' && b.team.teamId !== 'IPL_CSK') return -1;
          if (b.team.teamId === 'IPL_CSK' && a.team.teamId !== 'IPL_CSK') return 1;
          return (a.team.name || '').localeCompare(b.team.name || '');
        });
    }
  }

  const standingsById = new Map(pointsTable.map((row) => [row.team._id.toString(), row]));
  const enrichedTeams = iplTeams.map((t) => {
    const st = standingsById.get(t._id.toString());
    return {
      ...t,
      liveStats: st
        ? {
            played: st.played,
            won: st.won,
            lost: st.lost,
            tied: st.tied,
            nrr: st.nrr,
            points: st.points,
          }
        : { played: 0, won: 0, lost: 0, tied: 0, nrr: 0, points: 0 },
    };
  });

  // 1. IPL Caps & Leaders (Orange Cap, Purple Cap, Sixes, Best SR, Fielding, MVPs)
  const { PlayerMatchStats } = await import('../models/PlayerMatchStats');
  const matchIds = matches.map((m) => m._id);
  const pmsRows =
    matchIds.length > 0
      ? await PlayerMatchStats.find({
          matchId: { $in: matchIds },
          teamId: { $in: allIplObjectIds },
        })
          .populate('playerId')
          .lean()
      : [];

  const leaderAgg = new Map<
    string,
    {
      playerId: string;
      name: string;
      teamShortName: string;
      matchIds: Set<string>;
      batInn: number;
      notOuts: number;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      hs: number;
      fifties: number;
      hundreds: number;
      bowlInn: number;
      bowlBalls: number;
      runsConceded: number;
      wickets: number;
      bestW: number;
      bestR: number;
      catches: number;
      stumpings: number;
      runOuts: number;
    }
  >();

  for (const row of pmsRows) {
    const pObj: any = row.playerId;
    const pIdStr = (pObj?._id || row.playerId || '').toString();
    if (!pIdStr) continue;
    const tShort = row.teamId ? teamShortByObjectId.get(row.teamId.toString()) || 'IPL' : 'IPL';

    if (!leaderAgg.has(pIdStr)) {
      leaderAgg.set(pIdStr, {
        playerId: pIdStr,
        name: pObj?.fullName || pObj?.name || row.playerName || 'Player',
        teamShortName: tShort,
        matchIds: new Set<string>(),
        batInn: 0,
        notOuts: 0,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        hs: 0,
        fifties: 0,
        hundreds: 0,
        bowlInn: 0,
        bowlBalls: 0,
        runsConceded: 0,
        wickets: 0,
        bestW: -1,
        bestR: 999,
        catches: 0,
        stumpings: 0,
        runOuts: 0,
      });
    }

    const agg = leaderAgg.get(pIdStr)!;
    agg.teamShortName = tShort;
    if (row.matchId) agg.matchIds.add(row.matchId.toString());

    const bat = row.batting;
    if (bat && !bat.didNotBat && (bat.outStatus || '').toLowerCase() !== 'dnb') {
      agg.batInn++;
      const r = Number(bat.runs) || 0;
      const b = Number(bat.balls) || 0;
      const stLower = (bat.outStatus || '').toLowerCase();
      if (stLower.includes('not out') || stLower === 'not_out' || stLower === 'retired hurt') {
        agg.notOuts++;
      }
      agg.runs += r;
      agg.balls += b;
      agg.fours += Number(bat.fours) || 0;
      agg.sixes += Number(bat.sixes) || 0;
      if (r > agg.hs) agg.hs = r;
      if (r >= 100) agg.hundreds++;
      else if (r >= 50) agg.fifties++;
    }

    const bowl = row.bowling;
    if (bowl && !bowl.didNotBowl && (Number(bowl.overs) > 0 || Number(bowl.wickets) > 0 || Number(bowl.runsConceded) > 0)) {
      agg.bowlInn++;
      agg.bowlBalls += toBalls(Number(bowl.overs) || 0);
      const w = Number(bowl.wickets) || 0;
      const rc = Number(bowl.runsConceded) || 0;
      agg.runsConceded += rc;
      agg.wickets += w;
      if (w > agg.bestW || (w === agg.bestW && rc < agg.bestR)) {
        agg.bestW = w;
        agg.bestR = rc;
      }
    }

    if (row.fielding) {
      agg.catches += Number(row.fielding.catches) || 0;
      agg.stumpings += Number(row.fielding.stumpings) || 0;
      agg.runOuts += Number(row.fielding.runOuts) || 0;
    }
  }

  const allAggs = Array.from(leaderAgg.values()).map((a) => {
    const dismissals = Math.max(0, a.batInn - a.notOuts);
    const average = a.batInn > 0 ? parseFloat((dismissals > 0 ? a.runs / dismissals : a.runs).toFixed(2)) : 0;
    const strikeRate = a.balls > 0 ? parseFloat(((a.runs / a.balls) * 100).toFixed(2)) : 0;
    const overs = toOvers(a.bowlBalls);
    const economy = a.bowlBalls > 0 ? parseFloat(((a.runsConceded / a.bowlBalls) * 6).toFixed(2)) : 0;
    return {
      playerId: a.playerId,
      name: a.name,
      teamShortName: a.teamShortName,
      matches: a.matchIds.size,
      innings: a.batInn,
      runs: a.runs,
      balls: a.balls,
      average,
      strikeRate,
      fours: a.fours,
      sixes: a.sixes,
      highestScore: a.hs,
      fifties: a.fifties,
      hundreds: a.hundreds,
      bowlInnings: a.bowlInn,
      overs,
      runsConceded: a.runsConceded,
      wickets: a.wickets,
      economy,
      bestFigures: a.bestW >= 0 ? `${a.bestW}/${a.bestR}` : '-',
      catches: a.catches,
      stumpings: a.stumpings,
      runOuts: a.runOuts,
      totalDismissals: a.catches + a.stumpings + a.runOuts,
    };
  });

  const orangeCap = [...allAggs]
    .filter((p) => p.runs > 0 || p.innings > 0)
    .sort((a, b) => b.runs - a.runs || b.strikeRate - a.strikeRate)
    .slice(0, 10);

  const purpleCap = [...allAggs]
    .filter((p) => p.wickets > 0 || p.bowlInnings > 0)
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)
    .slice(0, 10);

  const mostSixes = [...allAggs]
    .filter((p) => p.sixes > 0)
    .sort((a, b) => b.sixes - a.sixes || b.runs - a.runs)
    .slice(0, 5);

  const qualifiedSr = allAggs.filter((p) => p.balls >= 10);
  const bestStrikeRate = (qualifiedSr.length > 0 ? [...qualifiedSr] : allAggs.filter((p) => p.balls > 0))
    .sort((a, b) => b.strikeRate - a.strikeRate || b.runs - a.runs)
    .slice(0, 5);

  const mostCatches = [...allAggs]
    .filter((p) => p.totalDismissals > 0)
    .sort((a, b) => b.totalDismissals - a.totalDismissals)
    .slice(0, 5);

  const mvpCounts = new Map<string, { playerId: string; name: string; teamShortName: string; count: number }>();
  for (const m of matches as any[]) {
    if (!m.mvp) continue;
    const mvpId = (m.mvp._id || m.mvp).toString();
    const mvpName = m.mvp.fullName || m.mvp.name || 'MVP';
    const matchedAgg = leaderAgg.get(mvpId);
    const mvpTeamShort = matchedAgg?.teamShortName || (m.mvp.iplTeamId ? String(m.mvp.iplTeamId).replace('IPL_', '') : 'IPL');
    const cur = mvpCounts.get(mvpId) || { playerId: mvpId, name: mvpName, teamShortName: mvpTeamShort, count: 0 };
    cur.count++;
    mvpCounts.set(mvpId, cur);
  }
  const mvps = Array.from(mvpCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // 2. CSK Head-to-Head vs All 9 IPL Teams
  const cskTeam = iplTeams.find((t) => t.teamId === 'IPL_CSK' || (t.name || '').toLowerCase().includes('chennai'));
  const isCskRef = (ref: any): boolean => {
    if (!ref) return false;
    const code = (ref.teamId || '').toUpperCase();
    const nm = (ref.name || '').toLowerCase();
    return code === 'IPL_CSK' || nm.includes('chennai');
  };

  const cskH2H = iplTeams
    .filter((t) => !isCskRef(t))
    .map((opp) => {
      const oppCode = (opp.teamId || '').toUpperCase();
      const oppNameLower = (opp.name || '').toLowerCase();
      const isOppRef = (ref: any): boolean => {
        if (!ref) return false;
        if (oppCode && ref.teamId && String(ref.teamId).toUpperCase() === oppCode) return true;
        return (ref.name || '').toLowerCase() === oppNameLower;
      };

      const h2hMatches = matches.filter(
        (m) => (isCskRef(m.teamA) && isOppRef(m.teamB)) || (isCskRef(m.teamB) && isOppRef(m.teamA))
      );

      let played = 0;
      let won = 0;
      let lost = 0;
      let tied = 0;
      let cskHighest = 0;
      let oppHighest = 0;

      for (const m of h2hMatches) {
        played++;
        const cskIsA = isCskRef(m.teamA);
        const cskRuns = cskIsA ? (Number(m.teamAScore?.runs) || 0) : (Number(m.teamBScore?.runs) || 0);
        const oppRuns = cskIsA ? (Number(m.teamBScore?.runs) || 0) : (Number(m.teamAScore?.runs) || 0);
        if (cskRuns > cskHighest) cskHighest = cskRuns;
        if (oppRuns > oppHighest) oppHighest = oppRuns;

        const winnerSide = determineMatchWinnerSide(m);
        if (winnerSide === 'tie') tied++;
        else if ((winnerSide === 'teamA' && cskIsA) || (winnerSide === 'teamB' && !cskIsA)) won++;
        else if (winnerSide) lost++;
      }

      const winRate = played > 0 ? Math.round((won / played) * 100) : 0;

      return {
        opponent: {
          _id: opp._id,
          teamId: opp.teamId,
          name: opp.name,
          shortName: opp.shortName || opp.abbreviation || opp.name,
          logo: opp.logoUrl || opp.logo || '',
        },
        played,
        won,
        lost,
        tied,
        winRate,
        cskHighest,
        oppHighest,
        lastResult: h2hMatches[0]?.result || null,
      };
    })
    .sort((a, b) => b.played - a.played || b.won - a.won || (a.opponent.name || '').localeCompare(b.opponent.name || ''));

  // 3. IPL Playoffs Bracket (Top 4 Seeds + linked stage matches)
  const seeds = pointsTable.slice(0, 4).map((r, i) => ({
    seed: i + 1,
    team: r.team,
    points: r.points,
    nrr: r.nrr,
  }));

  const findStageMatch = (stage: string) => matches.find((m: any) => m.stage === stage) || null;
  const resolveMatchTeamsOutcome = (m: any) => {
    if (!m) return { winner: null, loser: null };
    const side = determineMatchWinnerSide(m);
    const tA = m.teamA ? { _id: m.teamA._id, teamId: m.teamA.teamId, name: m.teamA.name, shortName: m.teamA.shortName || m.teamA.abbreviation || m.teamA.name, logo: m.teamA.logoUrl || m.teamA.logo || '' } : null;
    const tB = m.teamB ? { _id: m.teamB._id, teamId: m.teamB.teamId, name: m.teamB.name, shortName: m.teamB.shortName || m.teamB.abbreviation || m.teamB.name, logo: m.teamB.logoUrl || m.teamB.logo || '' } : null;
    if (side === 'teamA') return { winner: tA, loser: tB };
    if (side === 'teamB') return { winner: tB, loser: tA };
    return { winner: null, loser: null };
  };

  const q1Match = findStageMatch('qualifier1');
  const elMatch = findStageMatch('eliminator');
  const q2Match = findStageMatch('qualifier2');
  const finalMatch = findStageMatch('final');

  const q1Outcome = resolveMatchTeamsOutcome(q1Match);
  const elOutcome = resolveMatchTeamsOutcome(elMatch);
  const q2Outcome = resolveMatchTeamsOutcome(q2Match);
  const finalOutcome = resolveMatchTeamsOutcome(finalMatch);

  const playoffs = {
    seeds,
    qualifier1: {
      seedA: seeds[0]?.team || null,
      seedB: seeds[1]?.team || null,
      match: q1Match,
      winner: q1Outcome.winner,
      loser: q1Outcome.loser,
    },
    eliminator: {
      seedA: seeds[2]?.team || null,
      seedB: seeds[3]?.team || null,
      match: elMatch,
      winner: elOutcome.winner,
      loser: elOutcome.loser,
    },
    qualifier2: {
      seedA: q1Outcome.loser || null,
      seedB: elOutcome.winner || null,
      match: q2Match,
      winner: q2Outcome.winner,
      loser: q2Outcome.loser,
    },
    final: {
      seedA: q1Outcome.winner || null,
      seedB: q2Outcome.winner || null,
      match: finalMatch,
      champion: finalOutcome.winner,
    },
  };

  // CSK player stats summary (for full PDF export)
  const cskPlayers = allAggs
    .filter((p) => {
      const cskShort = (cskTeam?.shortName || 'CSK').toUpperCase();
      return p.teamShortName.toUpperCase() === cskShort || p.teamShortName.toUpperCase() === 'CSK';
    })
    .map((p) => ({
      fullName: p.name,
      matches: p.matches,
      batting: { runs: p.runs, strikeRate: p.strikeRate },
      bowling: { wickets: p.wickets, economy: p.economy },
      fielding: { catches: p.catches, stumpings: p.stumpings },
    }))
    .sort((a, b) => b.batting.runs - a.batting.runs || b.bowling.wickets - a.bowling.wickets);

  return {
    teams: enrichedTeams,
    pointsTable,
    matches,
    leaders: {
      orangeCap,
      purpleCap,
      mostSixes,
      bestStrikeRate,
      mostCatches,
      mvps,
    },
    cskH2H,
    playoffs,
    cskPlayers,
  };
};

export const getIplOverview = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?._id;
    const tournamentId = req.query.tournamentId as string | undefined;
    const data = await buildIplOverviewData(userId, tournamentId);

    res.json({
      success: true,
      data: {
        teams: data.teams,
        pointsTable: data.pointsTable,
        matches: data.matches,
        leaders: data.leaders,
        cskH2H: data.cskH2H,
        playoffs: data.playoffs,
      },
    });
  } catch (error: any) {
    console.error('Error fetching IPL overview:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to load IPL hub' });
  }
};

export const exportIplReport = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?._id;
    const tournamentId = req.query.tournamentId as string | undefined;
    const data = await buildIplOverviewData(userId, tournamentId);

    let tournamentName = 'All IPL Season';
    if (tournamentId && Types.ObjectId.isValid(tournamentId)) {
      const { Tournament } = await import('../models/Tournament');
      const tourney = await Tournament.findById(tournamentId).lean();
      if (tourney?.name) tournamentName = tourney.name;
    }

    const { PdfExportHelper } = await import('../utils/PdfExportHelper');
    const pdfBuffer = await PdfExportHelper.generateIplSeasonReportPdf({
      tournamentName,
      pointsTable: data.pointsTable,
      matches: data.matches,
      leaders: data.leaders,
      cskH2H: data.cskH2H,
      cskPlayers: data.cskPlayers,
    });

    const timestamp = new Date().toISOString().slice(0, 10);
    const filename = `cricpro_ipl_season_report_${timestamp}.pdf`;

    if (req.query.base64 === 'true' || req.body?.base64 === true) {
      res.json({
        success: true,
        format: 'pdf',
        filename,
        base64: pdfBuffer.toString('base64'),
      });
      return;
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (error: any) {
    console.error('Error exporting IPL report:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to generate IPL season PDF' });
  }
};

export const getTeamPlayerStats = async (req: Request, res: Response): Promise<void> => {
  try {
    const idParam = req.params.id;
    const tournamentId = req.query.tournamentId as string | undefined;
    const userId = (req as any).user?._id;

    let team: any = null;
    if (Types.ObjectId.isValid(idParam)) {
      team = await Team.findById(idParam).populate('players').lean();
    } else {
      team = await Team.findOne({ teamId: { $regex: new RegExp(`^${idParam}$`, 'i') } })
        .populate('players')
        .lean();
    }

    if (!team) {
      res.status(404).json({ success: false, message: 'Team not found' });
      return;
    }

    // Include sibling docs sharing the same franchise teamId (e.g. global + user-scoped IPL_CSK)
    let matchingTeamIds = [team._id];
    if (team.teamId) {
      const siblings = await Team.find({
        teamId: team.teamId,
        ...(userId
          ? { $or: [{ createdBy: userId }, { createdBy: null }, { createdBy: { $exists: false } }] }
          : {}),
      })
        .select('_id')
        .lean();
      if (siblings.length > 0) {
        matchingTeamIds = siblings.map((s) => s._id);
      }
    }

    // Load matches for ONLY this team
    const matchFilter: any = {
      $or: [{ teamA: { $in: matchingTeamIds } }, { teamB: { $in: matchingTeamIds } }],
    };
    if (userId) {
      matchFilter.createdBy = new Types.ObjectId(String(userId));
    }
    if (tournamentId && Types.ObjectId.isValid(tournamentId)) {
      matchFilter.tournamentId = new Types.ObjectId(tournamentId);
    }

    const teamMatches = await Match.find(matchFilter)
      .populate('teamA teamB venueId mvp')
      .sort({ date: -1 })
      .lean();

    const matchIds = teamMatches.map((m) => m._id);

    // Strictly fetch PlayerMatchStats where teamId is in matchingTeamIds so ONLY this team's players & stats appear
    const { PlayerMatchStats } = await import('../models/PlayerMatchStats');
    const pmsFilter: any = { teamId: { $in: matchingTeamIds } };
    if (userId || tournamentId) {
      pmsFilter.matchId = { $in: matchIds };
    }

    const statsRows = await PlayerMatchStats.find(pmsFilter)
      .populate('playerId')
      .lean();

    const playerAgg = new Map<string, {
      playerId: string;
      name: string;
      fullName: string;
      role: string;
      matchIds: Set<string>;
      batInnings: number;
      notOuts: number;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      highestScore: number;
      highestNotOut: boolean;
      fifties: number;
      hundreds: number;
      bowlInnings: number;
      bowlBalls: number;
      maidens: number;
      runsConceded: number;
      wickets: number;
      bestWickets: number;
      bestRuns: number;
      threeWickets: number;
      fiveWickets: number;
      catches: number;
      stumpings: number;
      runOuts: number;
    }>();

    for (const row of statsRows) {
      const pObj: any = row.playerId;
      const pIdStr = (pObj?._id || row.playerId || '').toString();
      if (!pIdStr) continue;

      if (!playerAgg.has(pIdStr)) {
        playerAgg.set(pIdStr, {
          playerId: pIdStr,
          name: pObj?.name || row.playerName || 'Player',
          fullName: pObj?.fullName || pObj?.name || row.playerName || 'Player',
          role: pObj?.role || '',
          matchIds: new Set<string>(),
          batInnings: 0,
          notOuts: 0,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          highestScore: 0,
          highestNotOut: false,
          fifties: 0,
          hundreds: 0,
          bowlInnings: 0,
          bowlBalls: 0,
          maidens: 0,
          runsConceded: 0,
          wickets: 0,
          bestWickets: -1,
          bestRuns: 999,
          threeWickets: 0,
          fiveWickets: 0,
          catches: 0,
          stumpings: 0,
          runOuts: 0,
        });
      }

      const agg = playerAgg.get(pIdStr)!;
      if (row.matchId) agg.matchIds.add(row.matchId.toString());

      // Batting aggregation (only for this team)
      const bat = row.batting;
      if (bat && !bat.didNotBat && (bat.outStatus || '').toLowerCase() !== 'dnb') {
        agg.batInnings++;
        const r = Number(bat.runs) || 0;
        const b = Number(bat.balls) || 0;
        const stLower = (bat.outStatus || '').toLowerCase();
        const isNotOut = stLower.includes('not out') || stLower === 'not_out' || stLower === 'retired hurt';
        if (isNotOut) agg.notOuts++;
        agg.runs += r;
        agg.balls += b;
        agg.fours += Number(bat.fours) || 0;
        agg.sixes += Number(bat.sixes) || 0;
        if (r > agg.highestScore || (r === agg.highestScore && isNotOut)) {
          agg.highestScore = r;
          agg.highestNotOut = isNotOut;
        }
        if (r >= 100) agg.hundreds++;
        else if (r >= 50) agg.fifties++;
      }

      // Bowling aggregation (only for this team)
      const bowl = row.bowling;
      if (bowl && !bowl.didNotBowl && (Number(bowl.overs) > 0 || Number(bowl.wickets) > 0 || Number(bowl.runsConceded) > 0)) {
        agg.bowlInnings++;
        const bBalls = toBalls(Number(bowl.overs) || 0);
        const wkts = Number(bowl.wickets) || 0;
        const rConc = Number(bowl.runsConceded) || 0;
        agg.bowlBalls += bBalls;
        agg.maidens += Number(bowl.maidens) || 0;
        agg.runsConceded += rConc;
        agg.wickets += wkts;
        if (wkts > agg.bestWickets || (wkts === agg.bestWickets && rConc < agg.bestRuns)) {
          agg.bestWickets = wkts;
          agg.bestRuns = rConc;
        }
        if (wkts >= 5 || Number(bowl.fiveWickets) > 0) agg.fiveWickets++;
        else if (wkts >= 3) agg.threeWickets++;
      }

      // Fielding aggregation (only for this team)
      const fld = row.fielding;
      if (fld) {
        agg.catches += Number(fld.catches) || 0;
        agg.stumpings += Number(fld.stumpings) || 0;
        agg.runOuts += Number(fld.runOuts) || 0;
      }
    }

    // Include squad-linked players who haven't played a match for this team yet (with 0 stats)
    if (!tournamentId && Array.isArray(team.players)) {
      for (const p of team.players as any[]) {
        if (!p || !p._id) continue;
        const pIdStr = p._id.toString();
        if (!playerAgg.has(pIdStr)) {
          playerAgg.set(pIdStr, {
            playerId: pIdStr,
            name: p.name || 'Player',
            fullName: p.fullName || p.name || 'Player',
            role: p.role || '',
            matchIds: new Set<string>(),
            batInnings: 0,
            notOuts: 0,
            runs: 0,
            balls: 0,
            fours: 0,
            sixes: 0,
            highestScore: 0,
            highestNotOut: false,
            fifties: 0,
            hundreds: 0,
            bowlInnings: 0,
            bowlBalls: 0,
            maidens: 0,
            runsConceded: 0,
            wickets: 0,
            bestWickets: -1,
            bestRuns: 999,
            threeWickets: 0,
            fiveWickets: 0,
            catches: 0,
            stumpings: 0,
            runOuts: 0,
          });
        }
      }
    }

    const players = Array.from(playerAgg.values())
      .map((agg) => {
        const dismissals = Math.max(0, agg.batInnings - agg.notOuts);
        const batAvg =
          agg.batInnings > 0
            ? parseFloat((dismissals > 0 ? agg.runs / dismissals : agg.runs).toFixed(2))
            : 0;
        const strikeRate =
          agg.balls > 0 ? parseFloat(((agg.runs / agg.balls) * 100).toFixed(2)) : 0;
        const totalOvers = toOvers(agg.bowlBalls);
        const economy =
          agg.bowlBalls > 0
            ? parseFloat(((agg.runsConceded / agg.bowlBalls) * 6).toFixed(2))
            : 0;
        const bowlAvg =
          agg.wickets > 0 ? parseFloat((agg.runsConceded / agg.wickets).toFixed(2)) : 0;

        return {
          playerId: agg.playerId,
          name: agg.name,
          fullName: agg.fullName,
          role: agg.role,
          matches: agg.matchIds.size,
          batting: {
            innings: agg.batInnings,
            notOuts: agg.notOuts,
            runs: agg.runs,
            balls: agg.balls,
            fours: agg.fours,
            sixes: agg.sixes,
            highestScore: agg.highestScore,
            highestLabel: `${agg.highestScore}${agg.highestNotOut ? '*' : ''}`,
            average: batAvg,
            strikeRate,
            fifties: agg.fifties,
            hundreds: agg.hundreds,
          },
          bowling: {
            innings: agg.bowlInnings,
            overs: totalOvers,
            maidens: agg.maidens,
            runsConceded: agg.runsConceded,
            wickets: agg.wickets,
            economy,
            average: bowlAvg,
            bestFigures: agg.bestWickets >= 0 ? `${agg.bestWickets}/${agg.bestRuns}` : '-',
            threeWickets: agg.threeWickets,
            fiveWickets: agg.fiveWickets,
          },
          fielding: {
            catches: agg.catches,
            stumpings: agg.stumpings,
            runOuts: agg.runOuts,
          },
        };
      })
      .sort((a, b) => {
        if (b.batting.runs !== a.batting.runs) return b.batting.runs - a.batting.runs;
        if (b.bowling.wickets !== a.bowling.wickets) return b.bowling.wickets - a.bowling.wickets;
        return b.matches - a.matches;
      });

    const summaryStandings = computeStandingsForTeams([team], teamMatches)[0];

    res.json({
      success: true,
      data: {
        team: {
          _id: team._id,
          teamId: team.teamId,
          name: team.name,
          shortName: team.shortName || team.abbreviation || team.name,
          logo: team.logoUrl || team.logo || '',
          stats: summaryStandings
            ? {
                matches: summaryStandings.played,
                wins: summaryStandings.won,
                losses: summaryStandings.lost,
                tied: summaryStandings.tied,
                nrr: summaryStandings.nrr,
                points: summaryStandings.points,
              }
            : team.stats,
        },
        players,
        matches: teamMatches,
      },
    });
  } catch (error: any) {
    console.error('Error fetching team player stats:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to fetch team player stats' });
  }
};

export default {
  createTeam,
  getTeams,
  getTeamById,
  getTeamByTeamId,
  resolveTeam,
  bulkImportTeams,
  getTeamHeadToHead,
  triggerAutoUpdate,
  getAutoUpdateStatus,
  getIplOverview,
  getTeamPlayerStats,
  exportIplReport,
};
