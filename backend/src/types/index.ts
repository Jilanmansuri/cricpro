import { Document, Types } from 'mongoose';

export interface IUser extends Document {
  username: string;
  email: string;
  password?: string;
  profilePic?: string;
  phone?: string;
  role: 'admin' | 'manager' | 'player';
  status: 'active' | 'inactive';
  refreshToken?: string;
  resetPasswordOtp?: string;
  resetPasswordExpires?: Date;
  createdAt: Date;
  updatedAt: Date;
  matchPassword(enteredPassword: string): Promise<boolean>;
}

export interface ICareerStats extends Document {
  playerId: Types.ObjectId;
  playerName?: string;
  batting: {
    matches: number;
    innings?: number;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    fifties: number;
    hundreds: number;
    fastestFifty?: number | null;
    fastestHundred?: number | null;
    ducks: number;
    highestScore: number;
    notOuts: number;
  };
  bowling: {
    innings?: number;
    overs: number;
    maidens: number;
    runsConceded: number;
    wickets: number;
    fiveWickets?: number;
    hattricks?: number;
    bestBowling: {
      wickets: number;
      runs: number;
    };
  };
  fielding: {
    catches: number;
    stumpings: number;
    runOuts: number;
  };
  wins: number;
  losses: number;
  mvps: number;
  rankingStats?: {
    daysAtNo1: number;
    daysInTop3: number;
    longestReignDays: number;
    isCurrentlyNo1: boolean;
    currentNo1Categories: string[];
    breakdown: Array<{
      format: string;
      category: string;
      daysAtNo1: number;
      daysInTop3: number;
      isCurrentNo1: boolean;
    }>;
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface IPlayer extends Document {
  name: string;
  fullName?: string;
  country?: string;
  nationalTeamId?: string;
  iplTeamId?: string;
  aliases: string[];
  profilePic?: string;
  role?: 'batsman' | 'bowler' | 'allrounder' | 'wicketkeeper';
  battingStyle?: string;
  bowlingStyle?: string;
  bowlingType?: 'pace' | 'spin' | 'unknown';
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITeam extends Document {
  teamId?: string;
  officialName?: string;
  displayName?: string;
  shortName?: string;
  abbreviation?: string;
  aliases?: string[];
  teamType?: 'international' | 'franchise' | 'domestic' | 'club' | 'other';
  country?: string;
  league?: string;
  logo?: string;
  logoUrl?: string;
  isActive?: boolean;
  name: string;
  players: Types.ObjectId[];
  stats: {
    matches: number;
    wins: number;
    losses: number;
    points: number;
    nrr: number;
  };
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITournament extends Document {
  name: string;
  startDate: Date;
  endDate: Date;
  organizer: Types.ObjectId;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITournamentTeam extends Document {
  tournamentId: Types.ObjectId;
  teamId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPointsTable extends Document {
  tournamentId: Types.ObjectId;
  teamId: Types.ObjectId;
  played: number;
  won: number;
  lost: number;
  tied: number;
  nrr: number;
  points: number;
  isManualOverride?: boolean;
  source?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IVenue extends Document {
  name: string;
  location?: string;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface IMatch extends Document {
  tournamentId?: Types.ObjectId;
  venueId: Types.ObjectId;
  date: Date;
  overs: number;
  format?: 'T20' | 'ODI' | 'Test' | string;
  stage?: 'league' | 'qualifier1' | 'eliminator' | 'qualifier2' | 'final';
  teamA: Types.ObjectId;
  teamB: Types.ObjectId;
  teamAScore: {
    runs: number;
    wickets: number;
    overs: number;
  };
  teamBScore: {
    runs: number;
    wickets: number;
    overs: number;
  };
  result: string;
  mvp?: Types.ObjectId;
  scorecardUrl?: string;
  ocrConfidence?: number;
  status?: 'completed' | 'live' | 'upcoming';
  toss?: {
    winner?: string | null;
    decision?: string | null;
  };
  pitchType?: 'batting' | 'balanced' | 'bowling_pace' | 'bowling_spin' | 'unknown';
  inningsMeta?: Array<{
    inningsNumber: number;
    battingTeamName?: string;
    extrasTotal?: number;
    oversProgression?: Array<{
      over: number;
      runs: number;
      wickets: number;
      cumulativeRuns?: number;
    }>;
    fallOfWickets?: Array<{
      wicketNumber: number;
      score: number;
      over?: number;
      batter?: string;
    }>;
    phaseBreakdown?: {
      powerplayRuns?: number;
      powerplayWickets?: number;
      middleRuns?: number;
      middleWickets?: number;
      deathRuns?: number;
      deathWickets?: number;
    };
  }>;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPlayerMatchStats extends Document {
  matchId: Types.ObjectId;
  playerId: Types.ObjectId;
  playerName?: string;
  teamId: Types.ObjectId;
  batting: {
    didNotBat: boolean;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    outStatus: string;
    fastestFiftyBalls?: number | null;
    fastestHundredBalls?: number | null;
  };
  bowling: {
    didNotBowl: boolean;
    overs: number;
    maidens: number;
    runsConceded: number;
    wickets: number;
    fiveWickets?: number;
    hattricks?: number;
  };
  fielding: {
    catches: number;
    stumpings: number;
    runOuts: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface IPlayerAlias extends Document {
  playerId: Types.ObjectId;
  alias: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IAward extends Document {
  tournamentId: Types.ObjectId;
  awardType: 'orange_cap' | 'purple_cap' | 'mvp';
  playerId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface INotification extends Document {
  userId: Types.ObjectId;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IActivityLog extends Document {
  userId: Types.ObjectId;
  action: string;
  details: string;
  timestamp: Date;
}

export interface IImage extends Document {
  url: string;
  publicId: string;
  createdAt: Date;
  updatedAt: Date;
}
