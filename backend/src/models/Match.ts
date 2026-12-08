import { Schema, model } from 'mongoose';
import { IMatch } from '../types';

const MatchSchema = new Schema<IMatch>(
  {
    tournamentId: {
      type: Schema.Types.ObjectId,
      ref: 'Tournament',
      index: true,
    },
    venueId: {
      type: Schema.Types.ObjectId,
      ref: 'Venue',
      index: true,
    },
    date: {
      type: Date,
      index: true,
    },
    overs: {
      type: Number,
      required: true,
    },
    format: {
      type: String,
      index: true,
    },
    stage: {
      type: String,
      enum: ['league', 'qualifier1', 'eliminator', 'qualifier2', 'final'],
      default: 'league',
      index: true,
    },
    teamA: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      index: true,
    },
    teamB: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      index: true,
    },
    teamAScore: {
      runs: { type: Number, default: 0 },
      wickets: { type: Number, default: 0 },
      overs: { type: Number, default: 0 },
    },
    teamBScore: {
      runs: { type: Number, default: 0 },
      wickets: { type: Number, default: 0 },
      overs: { type: Number, default: 0 },
    },
    result: {
      type: String,
    },
    mvp: {
      type: Schema.Types.ObjectId,
      ref: 'Player',
    },
    scorecardUrl: {
      type: String,
    },
    ocrConfidence: {
      type: Number,
      default: 1.0,
    },
    status: {
      type: String,
      enum: ['completed', 'live', 'upcoming'],
      default: 'completed',
      index: true,
    },
    toss: {
      winner: { type: String, default: null },
      decision: { type: String, default: null },
    },
    pitchType: {
      type: String,
      enum: ['batting', 'balanced', 'bowling_pace', 'bowling_spin', 'unknown'],
      default: 'unknown',
    },
    inningsMeta: [
      {
        inningsNumber: { type: Number },
        battingTeamName: { type: String },
        extrasTotal: { type: Number },
        oversProgression: [
          {
            over: { type: Number },
            runs: { type: Number },
            wickets: { type: Number },
            cumulativeRuns: { type: Number },
          },
        ],
        fallOfWickets: [
          {
            wicketNumber: { type: Number },
            score: { type: Number },
            over: { type: Number },
            batter: { type: String },
          },
        ],
        phaseBreakdown: {
          powerplayRuns: { type: Number },
          powerplayWickets: { type: Number },
          middleRuns: { type: Number },
          middleWickets: { type: Number },
          deathRuns: { type: Number },
          deathWickets: { type: Number },
        },
      },
    ],
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const Match = model<IMatch>('Match', MatchSchema);
