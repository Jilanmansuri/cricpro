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

export type MatchStage = 'league' | 'qualifier1' | 'eliminator' | 'qualifier2' | 'final';

export interface MatchStageOption {
  value: MatchStage;
  label: string;
  shortLabel: string;
  isPlayoff: boolean;
}

export const MATCH_STAGE_OPTIONS: MatchStageOption[] = [
  { value: 'league', label: 'League', shortLabel: 'LEAGUE', isPlayoff: false },
  { value: 'qualifier1', label: 'Qualifier 1', shortLabel: 'Q1', isPlayoff: true },
  { value: 'eliminator', label: 'Eliminator', shortLabel: 'ELIM', isPlayoff: true },
  { value: 'qualifier2', label: 'Qualifier 2', shortLabel: 'Q2', isPlayoff: true },
  { value: 'final', label: 'Final', shortLabel: 'FINAL', isPlayoff: true },
];

export function getMatchStageMeta(stage?: string | null): MatchStageOption {
  const normalized = String(stage || 'league').toLowerCase().trim();
  return MATCH_STAGE_OPTIONS.find((opt) => opt.value === normalized) || MATCH_STAGE_OPTIONS[0];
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
  stage?: MatchStage;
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

export interface AnalystChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  engine?: 'gemini-grounded' | 'database-deterministic';
  verifiedFactsCount?: number;
  dataLimitations?: string[];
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
  followUpSuggestions?: string[];
}

export interface PlayerDnaData {
  player: {
    _id: string;
    name: string;
    fullName?: string;
    country?: string;
    inferredRole: 'WK' | 'BAT' | 'AR' | 'BOWL';
    roleIsInferred: boolean;
  };
  format: string;
  sampleSize: { matches: number; battingInnings: number; bowlingInnings: number };
  battingDna: {
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    highestScore: number;
    notOuts: number;
    average: number;
    strikeRate: number;
    boundaryPercentage: number;
    boundaryBallRate: number;
    dotBallPercentage: { available: boolean; value: number | null; note: string };
    phasePerformance: { available: boolean; reason: string };
    paceVsSpin: { available: boolean; note: string };
  };
  bowlingDna: {
    overs: number;
    legalBalls: number;
    wickets: number;
    runsConceded: number;
    maidens: number;
    economyRate: number;
    bowlingAverage: number;
    bowlingStrikeRate: number;
    wicketsPerMatch: number;
    phasePerformance: { available: boolean; reason: string };
  };
  radarDimensions: Array<{ label: string; score: number }>;
  consistencyScore: number;
  trends: {
    direction: 'Rising' | 'Steady' | 'Dipping' | 'Insufficient Sample';
    recentAvgRuns: number;
    careerAvgRuns: number;
    recentStrikeRate: number;
    recentEconomy: number;
    points: Array<{ label: string; runs: number; strikeRate: number; wickets: number; economy: number }>;
  };
  profile: {
    playingStyle: string;
    playingStyleIsInferred: boolean;
    strengths: Array<{ text: string; isInferred: boolean }>;
    weaknesses: Array<{ text: string; isInferred: boolean }>;
    recommendations: string[];
  };
  similarPlayers: Array<{
    playerId: string;
    name: string;
    similarityPct: number;
    average: number;
    strikeRate: number;
    wickets: number;
    economy: number;
  }>;
  dataAvailability: string[];
}

export interface MatchMomentumPoint {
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
  battingMomentum: number;
  bowlingPressure: number;
}

export interface MatchMomentumData {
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
  overProgression: MatchMomentumPoint[];
  turningPoints: Array<{
    over: number;
    innings: 1 | 2;
    teamName: string;
    headline: string;
    impactScore: number;
    description: string;
  }>;
  highlights: {
    bestBattingOverOrSpell: string;
    mostEconomicalSpell: string;
    mostExpensiveSpellOrOver: string;
  };
  summary: string;
}

export interface MatchPredictionData {
  isPrediction: true;
  sufficientData: boolean;
  disclaimer: string;
  limitationReason?: string;
  availableMatches?: number;
  minRequiredMatches?: number;
  teamA: {
    _id: string;
    name: string;
    winProbability?: number;
    recentWinRate?: number;
    avgScore?: number;
  };
  teamB: {
    _id: string;
    name: string;
    winProbability?: number;
    recentWinRate?: number;
    avgScore?: number;
  };
  venue?: { _id: string; name: string } | null;
  expectedScoreRange?: {
    low: number;
    expected: number;
    high: number;
    maeMargin: number;
  };
  confidence?: {
    score: number;
    tier: 'High' | 'Moderate' | 'Low';
  };
  importantFactors?: Array<{
    factorKey: string;
    factorLabel: string;
    rawDiff: number;
    impactScore: number;
    favors: 'Team A' | 'Team B' | 'Neutral';
  }>;
  observedHeadToHead?: {
    played: number;
    teamAWins: number;
    teamBWins: number;
  };
  keyPlayers?: {
    teamA: { teamName: string; topBatters: any[]; topBowlers: any[] };
    teamB: { teamName: string; topBatters: any[]; topBowlers: any[] };
  };
  modelEvaluation?: {
    trained: boolean;
    sufficientData: boolean;
    sampleCount: number;
    minRequiredSamples: number;
    algorithm?: string;
    metrics?: {
      accuracy: number;
      rocAuc: number;
      brierScore: number;
      logLoss: number;
      scoreMae: number;
    };
    trainedAt?: string;
  };
}

export type FantasyRole = 'WK' | 'BAT' | 'AR' | 'BOWL';

export interface FantasyPoolPlayer {
  playerId: string;
  name: string;
  teamName: string;
  teamId: string;
  role: FantasyRole;
  credits: number;
  projectedPoints: number;
  recentFormPoints: number;
  stats: {
    matches: number;
    runs: number;
    battingAverage: number;
    strikeRate: number;
    wickets: number;
    economy: number;
    catches: number;
  };
}

export interface FantasyTeamCombination {
  strategy: 'balanced' | 'batting_heavy' | 'bowling_attack';
  label: string;
  totalCredits: number;
  remainingBudget: number;
  projectedTotalPoints: number;
  captain: { playerId: string; name: string; multiplier: number };
  viceCaptain: { playerId: string; name: string; multiplier: number };
  roleBreakdown: Record<FantasyRole, number>;
  teamBreakdown: Array<{ teamName: string; count: number }>;
  players: FantasyPoolPlayer[];
}

export interface ScenarioInputPayload {
  label?: string;
  preset: 'chase' | 'batter_balls' | 'bowler_over' | 'collapse';
  format?: 'T20' | 'ODI';
  targetRuns?: number;
  oversRemaining?: number;
  ballsToFace?: number;
  wicketsLost?: number;
  currentScore?: number;
  batterId?: string;
  bowlerId?: string;
}

export interface SimulationOutcome {
  label: string;
  isHypothetical: true;
  disclaimer: string;
  inputs: ScenarioInputPayload;
  requiredRunRate: number | null;
  projectedRunsAdded: { p10: number; median: number; p90: number; mean: number };
  projectedFinalTotal?: { p10: number; median: number; p90: number };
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
