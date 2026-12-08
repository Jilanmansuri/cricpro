import { Types } from 'mongoose';
import { RatingService } from '../RatingService';

export type CricketFormatFilter = 'ALL' | 'T20' | 'ODI' | 'Test';

export function buildOwnerFilter(userId?: Types.ObjectId | string): Record<string, any> {
  if (!userId) return {};
  const idObj = typeof userId === 'string' && Types.ObjectId.isValid(userId)
    ? new Types.ObjectId(userId)
    : userId;
  return {
    $or: [
      { createdBy: idObj },
      { createdBy: null },
      { createdBy: { $exists: false } },
    ],
  };
}

export function normalizeMatchFormat(match: any): 'T20' | 'ODI' | 'Test' | 'Other' {
  const raw = String(match?.format || '').trim().toUpperCase();
  const overs = Number(match?.overs) || 0;
  if (raw.includes('T20') || raw.includes('IPL') || raw.includes('T10') || (overs > 0 && overs <= 20)) {
    return 'T20';
  }
  if (raw.includes('ODI') || (overs > 20 && overs <= 60)) {
    return 'ODI';
  }
  if (raw.includes('TEST') || overs >= 90) {
    return 'Test';
  }
  return 'Other';
}

export function matchesFormatFilter(match: any, filter: string = 'ALL'): boolean {
  const normalizedFilter = String(filter || 'ALL').trim().toUpperCase();
  if (!normalizedFilter || normalizedFilter === 'ALL') return true;
  const bucket = normalizeMatchFormat(match).toUpperCase();
  return bucket === normalizedFilter;
}

export function getTeamDisplayName(team: any): string {
  if (!team) return 'Unknown Team';
  return team.displayName || team.shortName || team.name || team.officialName || 'Unknown Team';
}

export function resolveMatchWinnerSide(match: any): 'teamA' | 'teamB' | 'tie' | null {
  const resultText = String(match?.result || '').toLowerCase();
  if (
    resultText.includes('tie') ||
    resultText.includes('draw') ||
    resultText.includes('no result') ||
    resultText.includes('abandoned')
  ) {
    return 'tie';
  }

  const teamA = match?.teamA;
  const teamB = match?.teamB;
  const matchesTeam = (team: any): boolean => {
    if (!team || !resultText) return false;
    const candidates = [team.name, team.displayName, team.officialName, team.shortName, team.abbreviation]
      .filter(Boolean)
      .map((s: string) => s.toLowerCase().trim());
    return candidates.some((c: string) => c.length >= 2 && resultText.includes(`${c} won`));
  };

  const aWon = matchesTeam(teamA);
  const bWon = matchesTeam(teamB);
  if (aWon && !bWon) return 'teamA';
  if (bWon && !aWon) return 'teamB';

  const rA = Number(match?.teamAScore?.runs) || 0;
  const rB = Number(match?.teamBScore?.runs) || 0;
  if (rA > rB) return 'teamA';
  if (rB > rA) return 'teamB';
  if (rA === rB && rA > 0) return 'tie';
  return null;
}

export function inferPlayerRole(params: {
  explicitRole?: string;
  runs: number;
  ballsFaced: number;
  wickets: number;
  oversBowled: number;
  stumpings: number;
}): 'WK' | 'BAT' | 'AR' | 'BOWL' {
  const explicit = String(params.explicitRole || '').toLowerCase();
  if (explicit === 'wicketkeeper' || explicit === 'wk' || params.stumpings > 0) {
    return 'WK';
  }
  if (explicit === 'allrounder' || explicit === 'ar') return 'AR';
  if (explicit === 'bowler' || explicit === 'bowl') return 'BOWL';
  if (explicit === 'batsman' || explicit === 'batter' || explicit === 'bat') return 'BAT';

  const legalBallsBowled = RatingService.oversToLegalBalls(params.oversBowled);
  const hasMeaningfulBowling = legalBallsBowled >= 24 || params.wickets >= 2;
  const hasMeaningfulBatting = params.runs >= 50 && params.ballsFaced >= 35;

  if (hasMeaningfulBowling && hasMeaningfulBatting && params.runs >= params.wickets * 8) {
    return 'AR';
  }
  if (hasMeaningfulBowling && params.runs < Math.max(80, params.wickets * 14)) {
    return 'BOWL';
  }
  return 'BAT';
}

export function safeDiv(num: number, den: number, decimals = 2): number {
  if (!den || den <= 0 || !Number.isFinite(num)) return 0;
  return parseFloat((num / den).toFixed(decimals));
}

export function formatRunRate(runs: number, oversCricket: number): number {
  const balls = RatingService.oversToLegalBalls(oversCricket);
  if (balls <= 0) return 0;
  return parseFloat(((runs / balls) * 6).toFixed(2));
}
