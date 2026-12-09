import { Types } from 'mongoose';
import { PlayerMatchStatsRepository } from '../repositories/PlayerMatchStatsRepository';
import { CareerStatsRepository } from '../repositories/CareerStatsRepository';
import { TeamRepository } from '../repositories/TeamRepository';
import { MatchRepository } from '../repositories/MatchRepository';
import { PointsTableRepository } from '../repositories/PointsTableRepository';
import { PlayerRepository } from '../repositories/PlayerRepository';

export class StatsService {
  private playerMatchStatsRepository: PlayerMatchStatsRepository;
  private careerStatsRepository: CareerStatsRepository;
  private teamRepository: TeamRepository;
  private matchRepository: MatchRepository;
  private pointsTableRepository: PointsTableRepository;
  private playerRepository: PlayerRepository;

  constructor() {
    this.playerMatchStatsRepository = new PlayerMatchStatsRepository();
    this.careerStatsRepository = new CareerStatsRepository();
    this.teamRepository = new TeamRepository();
    this.matchRepository = new MatchRepository();
    this.pointsTableRepository = new PointsTableRepository();
    this.playerRepository = new PlayerRepository();
  }

  private addOvers(o1: number, o2: number): number {
    const balls1 = Math.floor(o1) * 6 + Math.round((o1 % 1) * 10);
    const balls2 = Math.floor(o2) * 6 + Math.round((o2 % 1) * 10);
    const totalBalls = balls1 + balls2;
    const overs = Math.floor(totalBalls / 6);
    const remainderBalls = totalBalls % 6;
    return overs + remainderBalls / 10;
  }

  private oversToBalls(overs: number): number {
    return Math.floor(overs) * 6 + Math.round((overs % 1) * 10);
  }

  public async recalculatePlayerCareer(playerId: Types.ObjectId): Promise<void> {
    const matchStatsList = await this.playerMatchStatsRepository.find({ playerId }, {});
    const matchesCount = matchStatsList.length;

    let runs = 0;
    let balls = 0;
    let fours = 0;
    let sixes = 0;
    let fifties = 0;
    let hundreds = 0;
    let ducks = 0;
    let highestScore = 0;
    let notOuts = 0;
    let fastestFifty: number | null = null;
    let fastestHundred: number | null = null;

    let oversBowled = 0;
    let maidens = 0;
    let runsConceded = 0;
    let wickets = 0;
    let fiveWickets = 0;
    let hattricks = 0;
    let bestWickets = 0;
    let bestRunsConceded = 999;

    let catches = 0;
    let stumpings = 0;
    let runOuts = 0;

    let battingInnings = 0;
    let bowlingInnings = 0;

    for (const stats of matchStatsList) {
      if (!stats.batting.didNotBat) {
        battingInnings++;
        const r = stats.batting.runs;
        runs += r;
        balls += stats.batting.balls;
        fours += stats.batting.fours;
        sixes += stats.batting.sixes;

        if (stats.batting.outStatus === 'not_out') {
          notOuts++;
        }

        if (r > highestScore) {
          highestScore = r;
        }

        if (r >= 100) {
          hundreds++;
        } else if (r >= 50) {
          fifties++;
        }

        // Track fastest 50 (only when recorded on match scorecard)
        const f50 = stats.batting.fastestFiftyBalls;
        if (typeof f50 === 'number' && f50 > 0) {
          if (fastestFifty === null || f50 < fastestFifty) {
            fastestFifty = f50;
          }
        }

        // Track fastest 100 (only when recorded on match scorecard)
        const f100 = stats.batting.fastestHundredBalls;
        if (typeof f100 === 'number' && f100 > 0) {
          if (fastestHundred === null || f100 < fastestHundred) {
            fastestHundred = f100;
          }
        }

        if (r === 0 && stats.batting.outStatus !== 'not_out') {
          ducks++;
        }
      }

      if (!stats.bowling.didNotBowl) {
        bowlingInnings++;
        oversBowled = this.addOvers(oversBowled, stats.bowling.overs);
        maidens += stats.bowling.maidens;
        runsConceded += stats.bowling.runsConceded;
        wickets += stats.bowling.wickets;

        // Auto-count 5-wicket hauls if wickets >= 5 or if fiveWickets > 0 recorded
        if (stats.bowling.wickets >= 5 || (stats.bowling.fiveWickets && stats.bowling.fiveWickets > 0)) {
          fiveWickets += (stats.bowling.fiveWickets || 1);
        }

        // Track hat-tricks
        if (stats.bowling.hattricks && stats.bowling.hattricks > 0) {
          hattricks += stats.bowling.hattricks;
        }

        const w = stats.bowling.wickets;
        const rCon = stats.bowling.runsConceded;

        if (w > bestWickets || (w === bestWickets && rCon < bestRunsConceded)) {
          bestWickets = w;
          bestRunsConceded = rCon;
        }
      }

      catches += stats.fielding.catches;
      stumpings += stats.fielding.stumpings;
      runOuts += stats.fielding.runOuts;
    }

    const matchIds = matchStatsList.map(s => s.matchId);
    const matches = await this.matchRepository.find({ _id: { $in: matchIds } });

    let wins = 0;
    let losses = 0;
    let mvps = 0;

    for (const match of matches) {
      if (match.mvp?.toString() === playerId.toString()) {
        mvps++;
      }

      const statsForMatch = matchStatsList.find(s => s.matchId.toString() === match._id.toString());
      if (statsForMatch) {
        const playerTeamId = statsForMatch.teamId.toString();
        const isTeamA = match.teamA.toString() === playerTeamId;
        const resultText = (match.result || '').toLowerCase();

        const teamA = await this.teamRepository.findById(match.teamA, undefined);
        const teamB = await this.teamRepository.findById(match.teamB, undefined);
        const teamAName = teamA?.name.toLowerCase() || 'team a';
        const teamBName = teamB?.name.toLowerCase() || 'team b';

        if (resultText.includes('draw') || resultText.includes('tie')) {
          // Tied
        } else if (
          (isTeamA && resultText.includes(teamAName)) ||
          (!isTeamA && resultText.includes(teamBName))
        ) {
          wins++;
        } else {
          losses++;
        }
      }
    }

    const player = await this.playerRepository.findById(playerId, undefined);

    await this.careerStatsRepository.updateOne(
      { playerId },
      {
        playerId,
        playerName: player?.name || '',
        batting: {
          matches: matchesCount,
          innings: battingInnings,
          runs,
          balls,
          fours,
          sixes,
          fifties,
          hundreds,
          fastestFifty,
          fastestHundred,
          ducks,
          highestScore,
          notOuts,
        },
        bowling: {
          innings: bowlingInnings,
          overs: oversBowled,
          maidens,
          runsConceded,
          wickets,
          fiveWickets,
          hattricks,
          bestBowling: {
            wickets: bestWickets,
            runs: bestRunsConceded === 999 ? 0 : bestRunsConceded,
          },
        },
        fielding: {
          catches,
          stumpings,
          runOuts,
        },
        wins,
        losses,
        mvps,
      },
      undefined,
      true
    );
  }

  public async recalculateTeamStats(teamId: Types.ObjectId): Promise<void> {
    const matches = await this.matchRepository.find({
      $or: [{ teamA: teamId }, { teamB: teamId }]
    });

    const team = await this.teamRepository.findById(teamId, undefined);
    if (!team) return;

    let played = 0;
    let wins = 0;
    let losses = 0;
    let points = 0;

    let totalRunsScored = 0;
    let totalOversFaced = 0;
    let totalRunsConceded = 0;
    let totalOversBowled = 0;

    for (const match of matches) {
      played++;
      const isTeamA = match.teamA.toString() === teamId.toString();
      const resultText = (match.result || '').toLowerCase();
      const teamNameLower = (team.name || '').toLowerCase();

      if (resultText.includes('tie') || resultText.includes('draw')) {
        points += 1;
      } else if (resultText.includes(teamNameLower)) {
        wins++;
        points += 2;
      } else {
        losses++;
      }

      const matchOversLimit = match.overs;

      if (isTeamA) {
        totalRunsScored += match.teamAScore.runs;
        const teamAFacedBalls = match.teamAScore.wickets === 10
          ? matchOversLimit * 6
          : this.oversToBalls(match.teamAScore.overs);
        totalOversFaced += teamAFacedBalls / 6;

        totalRunsConceded += match.teamBScore.runs;
        const teamBBalled = match.teamBScore.wickets === 10
          ? matchOversLimit * 6
          : this.oversToBalls(match.teamBScore.overs);
        totalOversBowled += teamBBalled / 6;
      } else {
        totalRunsScored += match.teamBScore.runs;
        const teamBFacedBalls = match.teamBScore.wickets === 10
          ? matchOversLimit * 6
          : this.oversToBalls(match.teamBScore.overs);
        totalOversFaced += teamBFacedBalls / 6;

        totalRunsConceded += match.teamAScore.runs;
        const teamABalled = match.teamAScore.wickets === 10
          ? matchOversLimit * 6
          : this.oversToBalls(match.teamAScore.overs);
        totalOversBowled += teamABalled / 6;
      }
    }

    let nrr = 0;
    const battingRate = totalOversFaced > 0 ? totalRunsScored / totalOversFaced : 0;
    const bowlingRate = totalOversBowled > 0 ? totalRunsConceded / totalOversBowled : 0;
    nrr = parseFloat((battingRate - bowlingRate).toFixed(3));

    await this.teamRepository.update(teamId, {
      stats: {
        matches: played,
        wins,
        losses,
        points,
        nrr
      }
    });
  }

  private doesResultMatchTeam(resultTextLower: string, team: any): boolean {
    if (!resultTextLower || !team) return false;
    const candidates = [
      team.name,
      team.officialName,
      team.displayName,
      team.shortName,
      team.abbreviation,
      ...(Array.isArray(team.aliases) ? team.aliases : []),
    ]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map(v => v.trim().toLowerCase());

    // Extract the winner name before " won " or " beat " when present
    const wonMatch = resultTextLower.match(/^(.+?)\s+(?:won|beat)\b/);
    const winnerPortion = wonMatch ? wonMatch[1].trim() : resultTextLower;

    for (const alias of candidates) {
      if (winnerPortion === alias) return true;
      if (wonMatch && winnerPortion.includes(alias) && alias.length >= 2) return true;
    }

    for (const alias of candidates) {
      if (alias.length >= 3 && resultTextLower.includes(`${alias} won`)) return true;
      if (alias.length >= 3 && resultTextLower.includes(alias)) return true;
    }
    return false;
  }

  public async recalculateTournamentPointsTable(tournamentId: Types.ObjectId): Promise<void> {
    // Preserve official / screenshot-seeded league standings when locked for this tournament
    const lockedCount = await this.pointsTableRepository.count({
      tournamentId,
      isManualOverride: true,
    });
    if (lockedCount > 0) {
      return;
    }

    const matches = await this.matchRepository.find({ tournamentId }, { populate: ['teamA', 'teamB'] });

    const teamIds = new Set<string>();
    for (const match of matches) {
      const aId = (match.teamA as any)?._id?.toString() || match.teamA?.toString();
      const bId = (match.teamB as any)?._id?.toString() || match.teamB?.toString();
      if (aId) teamIds.add(aId);
      if (bId) teamIds.add(bId);
    }

    // Remove stale standings rows for teams no longer having matches in this tournament
    if (teamIds.size === 0) {
      await this.pointsTableRepository.deleteMany({ tournamentId });
      return;
    }

    await this.pointsTableRepository.deleteMany({
      tournamentId,
      teamId: { $nin: Array.from(teamIds).map(id => new Types.ObjectId(id)) },
    });

    for (const idStr of teamIds) {
      const teamId = new Types.ObjectId(idStr);
      const teamMatches = matches.filter(m => {
        const aId = (m.teamA as any)?._id?.toString() || m.teamA?.toString();
        const bId = (m.teamB as any)?._id?.toString() || m.teamB?.toString();
        return aId === idStr || bId === idStr;
      });

      const team = await this.teamRepository.findById(teamId, undefined);
      if (!team) continue;

      let played = 0;
      let won = 0;
      let lost = 0;
      let tied = 0;
      let points = 0;

      let totalRunsScored = 0;
      let totalOversFaced = 0;
      let totalRunsConceded = 0;
      let totalOversBowled = 0;

      for (const match of teamMatches) {
        played++;
        const aId = (match.teamA as any)?._id?.toString() || match.teamA?.toString();
        const isTeamA = aId === idStr;
        const oppTeam = isTeamA ? match.teamB : match.teamA;
        const resultText = (match.result || '').toLowerCase();

        const teamWonByText = this.doesResultMatchTeam(resultText, team);
        const oppWonByText = this.doesResultMatchTeam(resultText, oppTeam);

        if (
          resultText.includes('tie') ||
          resultText.includes('draw') ||
          resultText.includes('no result') ||
          resultText.includes('abandoned')
        ) {
          tied++;
          points += 1;
        } else if (teamWonByText && !oppWonByText) {
          won++;
          points += 2;
        } else if (oppWonByText && !teamWonByText) {
          lost++;
        } else {
          // Score-based fallback when result text is ambiguous or uses short codes
          const myRuns = isTeamA ? (match.teamAScore?.runs || 0) : (match.teamBScore?.runs || 0);
          const oppRuns = isTeamA ? (match.teamBScore?.runs || 0) : (match.teamAScore?.runs || 0);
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

        const matchOversLimit = Number(match.overs) || 20;
        const aRuns = Number(match.teamAScore?.runs) || 0;
        const aWkts = Number(match.teamAScore?.wickets) || 0;
        const aOvers = Number(match.teamAScore?.overs) || 0;
        const bRuns = Number(match.teamBScore?.runs) || 0;
        const bWkts = Number(match.teamBScore?.wickets) || 0;
        const bOvers = Number(match.teamBScore?.overs) || 0;

        if (isTeamA) {
          totalRunsScored += aRuns;
          const teamAFacedBalls = aWkts >= 10 ? matchOversLimit * 6 : this.oversToBalls(aOvers);
          totalOversFaced += (teamAFacedBalls > 0 ? teamAFacedBalls : matchOversLimit * 6) / 6;

          totalRunsConceded += bRuns;
          const teamBBalled = bWkts >= 10 ? matchOversLimit * 6 : this.oversToBalls(bOvers);
          totalOversBowled += (teamBBalled > 0 ? teamBBalled : matchOversLimit * 6) / 6;
        } else {
          totalRunsScored += bRuns;
          const teamBFacedBalls = bWkts >= 10 ? matchOversLimit * 6 : this.oversToBalls(bOvers);
          totalOversFaced += (teamBFacedBalls > 0 ? teamBFacedBalls : matchOversLimit * 6) / 6;

          totalRunsConceded += aRuns;
          const teamABalled = aWkts >= 10 ? matchOversLimit * 6 : this.oversToBalls(aOvers);
          totalOversBowled += (teamABalled > 0 ? teamABalled : matchOversLimit * 6) / 6;
        }
      }

      const battingRate = totalOversFaced > 0 ? totalRunsScored / totalOversFaced : 0;
      const bowlingRate = totalOversBowled > 0 ? totalRunsConceded / totalOversBowled : 0;
      const nrr = parseFloat((battingRate - bowlingRate).toFixed(3));

      await this.pointsTableRepository.updateOne(
        { tournamentId, teamId },
        {
          $set: {
            tournamentId,
            teamId,
            played,
            won,
            lost,
            tied,
            nrr,
            points,
          },
        },
        undefined,
        true
      );
    }
  }
}
export default StatsService;
