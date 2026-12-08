import api from './api';
import { clientCache } from './cache';
import {
  MatchMomentumData,
  MatchPredictionData,
  PlayerDnaData,
  ScenarioInputPayload,
} from '../types/cricket';

export const askCricketAnalyst = async (payload: {
  question: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  context?: { playerId?: string; teamId?: string; matchId?: string; tournamentId?: string };
}) => {
  const res = await api.post('/intelligence/analyst/ask', payload, { timeout: 60000 });
  return res.data;
};

export const getPlayerDna = async (
  playerId: string,
  format: string = 'ALL',
  forceRefresh = false
): Promise<PlayerDnaData | null> => {
  const key = `player_dna_${playerId}_${format.toUpperCase()}`;
  if (!forceRefresh) {
    const cached = await clientCache.getAsync<PlayerDnaData>(key);
    if (cached) return cached;
  }
  const res = await api.get(`/intelligence/player-dna/${playerId}?format=${encodeURIComponent(format)}`);
  if (res.data?.success && res.data?.data) {
    clientCache.set(key, res.data.data, 10 * 60 * 1000);
    return res.data.data;
  }
  return null;
};

export const getMatchMomentum = async (
  matchId: string,
  forceRefresh = false
): Promise<MatchMomentumData | null> => {
  const key = `match_momentum_${matchId}`;
  if (!forceRefresh) {
    const cached = await clientCache.getAsync<MatchMomentumData>(key);
    if (cached) return cached;
  }
  const res = await api.get(`/intelligence/match-momentum/${matchId}`);
  if (res.data?.success && res.data?.data) {
    if (!res.data.data.isLive) {
      clientCache.set(key, res.data.data, 15 * 60 * 1000);
    }
    return res.data.data;
  }
  return null;
};

export const getPredictorStatus = async () => {
  const res = await api.get('/intelligence/predictor/status');
  return res.data?.data;
};

export const trainPredictorModel = async () => {
  const res = await api.post('/intelligence/predictor/train', {}, { timeout: 45000 });
  return res.data?.data;
};

export const predictMatch = async (payload: {
  teamAId: string;
  teamBId: string;
  venueId?: string;
  format?: string;
  overs?: number;
  tossWinnerId?: string;
  tossDecision?: 'bat' | 'bowl';
  pitchType?: 'batting' | 'balanced' | 'bowling_pace' | 'bowling_spin' | 'unknown';
}): Promise<MatchPredictionData> => {
  const res = await api.post('/intelligence/predictor/predict', payload, { timeout: 45000 });
  return res.data?.data;
};

export const getFantasyPool = async (teamIds?: string[]) => {
  const query = teamIds && teamIds.length > 0 ? `?teamIds=${encodeURIComponent(teamIds.join(','))}` : '';
  const res = await api.get(`/intelligence/fantasy/pool${query}`);
  return res.data?.data || [];
};

export const buildFantasyTeams = async (payload: {
  teamIds?: string[];
  budget?: number;
  maxPerTeam?: number;
}) => {
  const res = await api.post('/intelligence/fantasy/build', payload);
  return res.data?.data;
};

export const compareFantasyTeam = async (payload: {
  playerIds: string[];
  captainId?: string;
  viceCaptainId?: string;
  budget?: number;
}) => {
  const res = await api.post('/intelligence/fantasy/compare', payload);
  return res.data?.data;
};

export const runWhatIfSimulation = async (payload: {
  primary: ScenarioInputPayload;
  comparison?: ScenarioInputPayload;
}) => {
  const res = await api.post('/intelligence/simulator/run', payload);
  return res.data?.data;
};
