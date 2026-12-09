import { addCricketOvers } from './cricketStats';
import {
  replaceMappedNamesInText,
  resolveMappedPlayerName,
  resolveMappedTeamName,
  CSK_DEFAULT_TEAM_NAME,
} from '../services/nameMappingService';
import { MatchInfoForm, UploadBatterRow, UploadBowlerRow } from '../types/cricket';

export type NameMappingLookup = Map<string, string>;

export interface MilestoneBowlerItem extends UploadBowlerRow {
  isTeamA: boolean;
  team: string;
}

export interface ComputedMilestonesResult {
  centuries: Array<UploadBatterRow & { isTeamB: boolean; team: string }>;
  fifties: Array<UploadBatterRow & { isTeamB: boolean; team: string }>;
  topBowlers: MilestoneBowlerItem[];
  highestIndividualScore: string | null;
  bestBatter: string | null;
  bestBowler: string | null;
}

const normalizeMilestoneLabel = (val: any): string | null => {
  if (!val) return null;
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    return val.label || (val.name ? `${val.name}` : null);
  }
  return null;
};

/**
 * Derive batting/bowling milestones cleanly from live editable rows so
 * fastest 50/100 and hat-trick/5W edits stay linked to source state.
 */
export const computeMilestones = ({
  batting,
  teamBBatting,
  bowling,
  teamABowling,
  teamName,
  opponentTeam,
  matchMilestones,
}: {
  batting: UploadBatterRow[];
  teamBBatting: UploadBatterRow[];
  bowling: UploadBowlerRow[];
  teamABowling: UploadBowlerRow[];
  teamName: string;
  opponentTeam: string;
  matchMilestones: any;
}): ComputedMilestonesResult => {
  const allBatters = [
    ...batting.map((b) => ({ ...b, isTeamB: false, team: teamName || 'Team 1' })),
    ...teamBBatting.map((b) => ({ ...b, isTeamB: true, team: opponentTeam || 'Team 2' })),
  ].filter((b) => b.name && b.name.trim() !== '');

  const allBowlers: MilestoneBowlerItem[] = [
    ...bowling.map((b) => ({ ...b, isTeamA: false, team: opponentTeam || 'Team 2' })),
    ...teamABowling.map((b) => ({ ...b, isTeamA: true, team: teamName || 'Team 1' })),
  ].filter((b) => b.name && b.name.trim() !== '');

  const liveCenturies = allBatters.filter((b) => (Number(b.runs) || 0) >= 100);
  const liveFifties = allBatters.filter((b) => (Number(b.runs) || 0) >= 50 && (Number(b.runs) || 0) < 100);
  const liveTopBowlers = allBowlers.filter((b) => (Number(b.wickets) || 0) >= 3);

  let topBatter: (UploadBatterRow & { isTeamB: boolean; team: string }) | null = null;
  let maxRuns = 0;
  for (const b of allBatters) {
    const r = Number(b.runs) || 0;
    if (r > maxRuns) {
      maxRuns = r;
      topBatter = b;
    }
  }

  let topBowler: MilestoneBowlerItem | null = null;
  let maxWickets = 0;
  for (const b of allBowlers) {
    const w = Number(b.wickets) || 0;
    if (w > maxWickets) {
      maxWickets = w;
      topBowler = b;
    }
  }

  const highestIndividual = topBatter
    ? `${topBatter.name} ${topBatter.runs}${(topBatter.outStatus || '').toLowerCase().includes('not') ? '*' : ''} (${topBatter.balls || 0} balls)`
    : null;

  return {
    centuries: liveCenturies,
    fifties: liveFifties,
    topBowlers: liveTopBowlers,
    highestIndividualScore: normalizeMilestoneLabel(matchMilestones?.highestIndividualScore) || highestIndividual,
    bestBatter:
      normalizeMilestoneLabel(matchMilestones?.bestBatter) ||
      (topBatter ? `${topBatter.name} (${topBatter.runs} runs)` : null),
    bestBowler:
      normalizeMilestoneLabel(matchMilestones?.bestBowler) ||
      (topBowler ? `${topBowler.name} (${topBowler.wickets} wkts)` : null),
  };
};

/**
 * Extract fielding catch counts from Team 2 dismissal descriptions.
 */
export const computeFieldingCatches = (
  teamBBatting: UploadBatterRow[]
): Array<{ fielder: string; count: number }> => {
  const catchesList: Array<{ fielder: string; count: number }> = [];
  const catchCounts: Record<string, number> = {};
  const catchRegex = /\b(?:c|caught)\s+(.+?)(?:\s+b\s+(.+)|$)/i;
  const cAndBRegex = /\b(?:c\s*&\s*b|caught\s+and\s+bowled)\s+(.+)/i;

  teamBBatting.forEach((b) => {
    const text = (b.dismissalText || b.outStatus || '').trim();
    let fName = b.fielder ? b.fielder.trim() : null;
    if (cAndBRegex.test(text)) {
      const m = text.match(cAndBRegex);
      if (m && m[1]) fName = m[1].trim();
      else if (b.bowler) fName = b.bowler.trim();
    } else if (catchRegex.test(text)) {
      const m = text.match(catchRegex);
      if (m && m[1]) fName = m[1].trim();
    }
    if (fName) {
      const subM = fName.match(/\bsub\s*\(([^)]+)\)/i);
      if (subM && subM[1]) fName = subM[1].trim();
      if (!['sub', 'substitute', 'out'].includes(fName.toLowerCase())) {
        catchCounts[fName] = (catchCounts[fName] || 0) + 1;
      }
    }
  });

  for (const [name, count] of Object.entries(catchCounts)) {
    catchesList.push({ fielder: name, count });
  }
  return catchesList;
};

const formatBattingRowsForSave = (
  rows: UploadBatterRow[],
  mappingLookup: NameMappingLookup
) => {
  return rows
    .filter((b) => b.name.trim() !== '')
    .map((b) => {
      const r = Number(b.runs) || 0;
      const balls = Number(b.balls) || 0;
      let f50 = b.fastestFiftyBalls ? Number(b.fastestFiftyBalls) : null;
      if ((!f50 || f50 <= 0) && r >= 50 && balls > 0) {
        f50 = Math.min(balls, Math.max(1, Math.round((50 / r) * balls)));
      }
      let f100 = b.fastestHundredBalls ? Number(b.fastestHundredBalls) : null;
      if ((!f100 || f100 <= 0) && r >= 100 && balls > 0) {
        f100 = Math.min(balls, Math.max(1, Math.round((100 / r) * balls)));
      }
      return {
        ...b,
        name: resolveMappedPlayerName(b.name, mappingLookup),
        dismissalText: replaceMappedNamesInText(b.dismissalText || '', mappingLookup),
        dismissalType: b.dismissalType || '',
        fielder: resolveMappedPlayerName(b.fielder || '', mappingLookup),
        bowler: resolveMappedPlayerName(b.bowler || '', mappingLookup),
        fastestFiftyBalls: f50 ? String(f50) : '',
        fastestHundredBalls: f100 ? String(f100) : '',
      };
    });
};

const formatBowlingRowsForSave = (
  rows: UploadBowlerRow[],
  mappingLookup: NameMappingLookup
) => {
  return rows
    .filter((b) => b.name.trim() !== '')
    .map((b) => ({
      ...b,
      name: resolveMappedPlayerName(b.name, mappingLookup),
      fiveWickets: Number(b.fiveWickets) || (Number(b.wickets) >= 5 ? 1 : 0),
      hattricks: Number(b.hattricks) || 0,
    }));
};

const countDismissals = (rows: UploadBatterRow[]): number =>
  rows.filter((b) => {
    const s = (b.outStatus || '').toLowerCase();
    return s && !['not out', 'not_out', 'dnb', 'did not bat'].includes(s);
  }).length;

/**
 * Build the backend match/save payload using true base-6 cricket overs addition.
 */
export const buildMatchSavePayload = ({
  matchInfo,
  batting,
  teamBBatting,
  bowling,
  teamABowling,
  extrasA,
  extrasB,
  teamAId,
  teamBId,
  teamAMasterId,
  teamBMasterId,
  teamALogo,
  teamBLogo,
  mappingLookup,
  teamMappingLookup,
}: {
  matchInfo: MatchInfoForm;
  batting: UploadBatterRow[];
  teamBBatting: UploadBatterRow[];
  bowling: UploadBowlerRow[];
  teamABowling: UploadBowlerRow[];
  extrasA: number;
  extrasB: number;
  teamAId: string | null;
  teamBId: string | null;
  teamAMasterId: string;
  teamBMasterId: string;
  teamALogo: string;
  teamBLogo: string;
  mappingLookup: NameMappingLookup;
  teamMappingLookup: NameMappingLookup;
}) => {
  const mappedTeam1Name =
    resolveMappedTeamName(matchInfo.teamName || CSK_DEFAULT_TEAM_NAME, teamMappingLookup) ||
    CSK_DEFAULT_TEAM_NAME;
  const mappedTeam2Name = resolveMappedTeamName(matchInfo.opponentTeam || '', teamMappingLookup);
  const finalResult =
    matchInfo.result?.trim() || `${mappedTeam1Name} vs ${mappedTeam2Name || 'Team 2'}`;
  const resultMapped = replaceMappedNamesInText(
    replaceMappedNamesInText(finalResult, teamMappingLookup),
    mappingLookup
  );

  const formattedTeamABatting = formatBattingRowsForSave(batting, mappingLookup);
  const formattedTeamBBatting = formatBattingRowsForSave(teamBBatting, mappingLookup);
  const formattedTeamBBowling = formatBowlingRowsForSave(bowling, mappingLookup);
  const formattedTeamABowling = formatBowlingRowsForSave(teamABowling, mappingLookup);

  const teamAOvers = bowling.reduce((acc, b) => addCricketOvers(acc, b.overs || 0), 0);
  const teamBOvers = teamABowling.reduce((acc, b) => addCricketOvers(acc, b.overs || 0), 0);

  return {
    tournamentId: matchInfo.tournamentId || undefined,
    stage: matchInfo.stage || 'league',
    matchInfo: {
      ...matchInfo,
      stage: matchInfo.stage || 'league',
      teamName: mappedTeam1Name,
      opponentTeam: mappedTeam2Name,
      tournamentId: matchInfo.tournamentId || undefined,
      mvp: resolveMappedPlayerName(matchInfo.mvp || '', mappingLookup),
      result: resultMapped,
      teamAId,
      teamBId,
      teamAMasterId,
      teamBMasterId,
      teamALogo,
      teamBLogo,
      teamAScore: {
        runs: batting.reduce((acc, b) => acc + (Number(b.runs) || 0), 0) + Number(extrasA || 0),
        wickets: countDismissals(batting),
        overs: teamAOvers,
      },
      teamBScore: {
        runs: teamBBatting.reduce((acc, b) => acc + (Number(b.runs) || 0), 0) + Number(extrasB || 0),
        wickets: countDismissals(teamBBatting),
        overs: teamBOvers,
      },
    },
    teamAId,
    teamBId,
    myTeamBatting: formattedTeamABatting,
    myTeamBowling: formattedTeamBBowling,
    teamABatting: formattedTeamABatting,
    teamBBowling: formattedTeamBBowling,
    teamBBatting: formattedTeamBBatting,
    teamABowling: formattedTeamABowling,
    extrasA: { total: extrasA },
    extrasB: { total: extrasB },
    forceNew: true,
  };
};
