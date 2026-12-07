export interface TeamInfo {
  _id?: string;
  teamId?: string;
  name: string;
  officialName?: string;
  displayName?: string;
  shortName?: string;
  abbreviation?: string;
  flag?: string;
  logo?: string | null;
  logoUrl?: string | null;
  color?: string;
  league?: string;
  teamType?: string;
  stats?: {
    matches?: number;
    wins?: number;
    losses?: number;
    ties?: number;
    nrr?: number;
    points?: number;
  };
  liveStats?: {
    played: number;
    won: number;
    lost: number;
    tied: number;
    nrr: number;
    points: number;
  };
}

export interface PlayerSummary {
  _id: string;
  id?: string;
  name: string;
  fullName?: string;
  role?: string;
  country?: string;
  nationalTeamId?: string;
  iplTeamId?: string;
  aliases?: string[];
  battingStyle?: string;
  bowlingStyle?: string;
}

export interface BattingStats {
  matches?: number;
  innings?: number;
  runs: number;
  balls: number;
  fours?: number;
  sixes?: number;
  fifties?: number;
  hundreds?: number;
  highestScore?: number;
  highestLabel?: string;
  notOuts?: number;
  strikeRate?: number;
  average?: number;
  fastestFifty?: number | null;
  fastestHundred?: number | null;
  fastestFiftyBalls?: number | null;
  fastestHundredBalls?: number | null;
  didNotBat?: boolean;
  outStatus?: string;
}

export interface BowlingStats {
  matches?: number;
  innings?: number;
  overs: number;
  maidens?: number;
  runsConceded: number;
  wickets: number;
  economy?: number;
  average?: number;
  fiveWickets?: number;
  threeWickets?: number;
  hattricks?: number;
  bestFigures?: string;
  bestBowling?: {
    wickets: number;
    runs: number;
  };
  didNotBowl?: boolean;
}

export interface FieldingStats {
  catches: number;
  runOuts: number;
  stumpings: number;
}

export interface LeaderboardItem {
  _id?: string;
  id?: string;
  playerId?: PlayerSummary | string;
  playerProfileId?: string;
  playerName?: string;
  team?: TeamInfo | null;
  opponent?: TeamInfo | null;
  date?: string;
  mvps?: number;
  matches?: number;
  isMatchSpell?: boolean;
  batting?: BattingStats;
  bowling?: BowlingStats;
  fielding?: FieldingStats;
}

export interface LeaderboardData {
  division?: string;
  format?: string;
  topBatsmen: LeaderboardItem[];
  topBowlers: LeaderboardItem[];
  topFielders?: LeaderboardItem[];
  topFastestFifties?: LeaderboardItem[];
  topFastestHundreds?: LeaderboardItem[];
  topBestBowling?: LeaderboardItem[];
  topMvps?: LeaderboardItem[];
}

export interface RecordItem {
  id?: string;
  title: string;
  category?: string;
  badge?: string;
  statValue: string;
  statLabel?: string;
  player?: { _id?: string | null; id?: string | null; name: string; fullName?: string } | null;
  team?: TeamInfo | null;
  opponent?: TeamInfo | null;
  details?: string;
  date?: string | null;
}

export interface RecordsData {
  division?: string;
  rankings: RecordItem[];
  batting: RecordItem[];
  bowling: RecordItem[];
  fielding: RecordItem[];
  team: RecordItem[];
}

export interface RankingEntry {
  playerId: string | { _id: string; name?: string; fullName?: string };
  playerName: string;
  rating: number;
  rank?: number;
  team?: TeamInfo | null;
  trend?: {
    change: number;
    isNew?: boolean;
  };
  stats?: Record<string, number | string>;
  components?: Record<string, number>;
}

export interface RankingsData {
  format?: string;
  scope?: string;
  batters: RankingEntry[];
  bowlers: RankingEntry[];
  allRounders: RankingEntry[];
}

export interface MatchSummary {
  _id: string;
  date: string;
  overs: number;
  format?: string;
  stage?: 'league' | 'qualifier1' | 'eliminator' | 'qualifier2' | 'final';
  result?: string;
  teamA?: TeamInfo;
  teamB?: TeamInfo;
  teamAScore?: { runs: number; wickets: number; overs: number };
  teamBScore?: { runs: number; wickets: number; overs: number };
  venueId?: { _id?: string; name?: string } | null;
  tournamentId?: { _id?: string; name?: string } | null;
  mvp?: PlayerSummary | string | null;
}

export interface TournamentSummary {
  _id: string;
  name: string;
  format?: string;
  startDate?: string;
  endDate?: string;
  matchesCount?: number;
  teamsCount?: number;
  status?: string;
}

export interface UploadBatterRow {
  id: string;
  name: string;
  outStatus: string;
  runs: string;
  balls: string;
  fours: string;
  sixes: string;
  dismissalText?: string;
  dismissalType?: string;
  fielder?: string;
  bowler?: string;
  fastestFiftyBalls?: string;
  fastestHundredBalls?: string;
}

export interface UploadBowlerRow {
  id: string;
  name: string;
  overs: string;
  maidens: string;
  runs: string;
  wickets: string;
  hattricks?: string;
  fiveWickets?: string;
}

export interface MatchInfoForm {
  date: string;
  teamName: string;
  opponentTeam: string;
  venueName: string;
  tournamentId: string;
  matchType: string;
  overs: string;
  result: string;
  mvp: string;
}

export interface TeamCandidate {
  id?: string;
  teamId?: string;
  name: string;
  confidence?: number;
  matchReason?: string;
  logo?: string;
}

export interface MissingFieldItem {
  key: string;
  label: string;
  placeholder: string;
  value: string;
}

export interface MilestonesSummary {
  centuries?: Array<{ name: string; label: string; runs: number; balls?: number; fours?: number; sixes?: number }>;
  fifties?: Array<{ name: string; label: string; runs: number; balls?: number; fours?: number; sixes?: number }>;
  topBowlers?: Array<{ id?: string; name: string; overs?: string | number; wickets?: number; runs?: number; fiveWickets?: string | number; hattricks?: string | number; isTeamA?: boolean; label?: string }>;
  catches?: Array<{ name: string; teamName?: string }>;
  bestBatter?: { name: string; runs?: number; balls?: number; fours?: number; sixes?: number; label?: string } | null;
  bestBowler?: { name: string; wickets?: number; runs?: number; overs?: string | number; label?: string } | null;
  highestIndividualScore?: { name: string; runs?: number; balls?: number; label?: string } | null;
  suggestedMvp?: string | null;
}
