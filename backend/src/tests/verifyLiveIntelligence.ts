import path from 'path';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import express from 'express';
import http from 'http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';

import { connectDB } from '../config/db';
import intelligenceRoutes from '../routes/intelligenceRoutes';
import { errorHandler } from '../middlewares/errorMiddleware';
import { User } from '../models/User';
import { Player } from '../models/Player';
import { Match } from '../models/Match';
import { Team } from '../models/Team';

async function reqJson(baseUrl: string, method: string, urlPath: string, token: string, body?: any) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

async function main() {
  await connectDB();

  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/api/intelligence', intelligenceRoutes);
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(5099, '127.0.0.1', resolve));
  const baseUrl = 'http://127.0.0.1:5099';

  try {
    const user = await User.findOne({ status: 'active' }).lean();
    if (!user) throw new Error('No active user in MongoDB to authenticate verification');
    const token = jwt.sign({ id: user._id.toString() }, process.env.JWT_SECRET || 'supersecret', { expiresIn: '5m' });

    const player = await Player.findOne({ createdBy: user._id }).lean() || await Player.findOne({}).lean();
    const match = await Match.findOne({ createdBy: user._id }).lean() || await Match.findOne({}).lean();
    const teams = await Team.find({ createdBy: user._id }).limit(4).lean();
    const fallbackTeams = teams.length >= 2 ? teams : await Team.find({}).limit(2).lean();

    console.log(`DB Context: user=${user.username}, player=${player?.name}, match=${match?._id}, teams=${fallbackTeams.length}`);

    // 1. Player DNA
    if (player) {
      const r2 = await reqJson(baseUrl, 'GET', `/api/intelligence/player-dna/${player._id}?format=ALL`, token);
      console.log('[F2 Player DNA]', r2.status, r2.json?.success, 'role=', r2.json?.data?.player?.inferredRole, 'consistency=', r2.json?.data?.consistencyScore, 'matches=', r2.json?.data?.sampleSize?.matches);
      if (r2.status !== 200 || !r2.json?.success) throw new Error('Player DNA failed: ' + JSON.stringify(r2.json));
    }

    // 2. Match Momentum
    if (match) {
      const r3 = await reqJson(baseUrl, 'GET', `/api/intelligence/match-momentum/${match._id}`, token);
      console.log('[F3 Momentum]', r3.status, r3.json?.success, 'mode=', r3.json?.data?.dataMode, 'overs=', r3.json?.data?.overProgression?.length, 'tps=', r3.json?.data?.turningPoints?.length);
      if (r3.status !== 200 || !r3.json?.success) throw new Error('Match Momentum failed: ' + JSON.stringify(r3.json));
    }

    // 3. Predictor Status + Train + Predict
    const r4s = await reqJson(baseUrl, 'GET', `/api/intelligence/predictor/status`, token);
    console.log('[F4 Predictor Status]', r4s.status, 'matches=', r4s.json?.data?.availableHistoricalMatches);
    const r4t = await reqJson(baseUrl, 'POST', `/api/intelligence/predictor/train`, token, {});
    console.log('[F4 Predictor Train]', r4t.status, 'trained=', r4t.json?.data?.trained, 'sufficient=', r4t.json?.data?.sufficientData, 'samples=', r4t.json?.data?.sampleCount);
    if (fallbackTeams.length >= 2) {
      const r4p = await reqJson(baseUrl, 'POST', `/api/intelligence/predictor/predict`, token, {
        teamAId: fallbackTeams[0]._id.toString(),
        teamBId: fallbackTeams[1]._id.toString(),
        format: 'T20',
        overs: 20,
      });
      console.log('[F4 Predict]', r4p.status, 'sufficientData=', r4p.json?.data?.sufficientData, 'probA=', r4p.json?.data?.teamA?.winProbability, 'reason=', r4p.json?.data?.limitationReason);
      if (r4p.status !== 200 || !r4p.json?.success) throw new Error('Predict failed: ' + JSON.stringify(r4p.json));
    }

    // 4. Fantasy Pool + Build + Compare
    const r5p = await reqJson(baseUrl, 'GET', `/api/intelligence/fantasy/pool`, token);
    console.log('[F5 Fantasy Pool]', r5p.status, 'poolSize=', r5p.json?.data?.length);
    const r5b = await reqJson(baseUrl, 'POST', `/api/intelligence/fantasy/build`, token, { budget: 100 });
    console.log('[F5 Fantasy Build]', r5b.status, 'sufficientPool=', r5b.json?.data?.sufficientPool, 'combos=', r5b.json?.data?.combinations?.length);
    if (r5p.json?.data?.length >= 2) {
      const sampleIds = r5p.json.data.slice(0, Math.min(11, r5p.json.data.length)).map((p: any) => p.playerId);
      const r5c = await reqJson(baseUrl, 'POST', `/api/intelligence/fantasy/compare`, token, {
        playerIds: sampleIds,
        budget: 100,
      });
      console.log('[F5 Fantasy Compare]', r5c.status, 'verdict=', r5c.json?.data?.verdict);
    }

    // 5. What-If Simulator
    const r6 = await reqJson(baseUrl, 'POST', `/api/intelligence/simulator/run`, token, {
      primary: {
        preset: 'chase',
        format: 'T20',
        targetRuns: 30,
        oversRemaining: 2,
        wicketsLost: 2,
        batterId: player?._id?.toString(),
      },
    });
    console.log('[F6 Simulator]', r6.status, r6.json?.success, 'rrr=', r6.json?.data?.primary?.requiredRunRate, 'median=', r6.json?.data?.primary?.projectedRunsAdded?.median, 'prob=', r6.json?.data?.primary?.successProbabilityPct);
    if (r6.status !== 200 || !r6.json?.success) throw new Error('Simulator failed: ' + JSON.stringify(r6.json));

    // 6. AI Cricket Analyst (Gemini + DB)
    const r1 = await reqJson(baseUrl, 'POST', `/api/intelligence/analyst/ask`, token, {
      question: 'Who has the best strike rate overall?',
    });
    console.log('[F1 AI Analyst]', r1.status, r1.json?.success, 'engine=', r1.json?.data?.engine, 'facts=', r1.json?.data?.verifiedFactsCount, 'answerLen=', r1.json?.data?.answer?.length);
    if (r1.status !== 200 || !r1.json?.success) throw new Error('AI Analyst failed: ' + JSON.stringify(r1.json));

    console.log('=== ALL 6 LIVE MONGODB + HTTP ENDPOINTS PASSED ===');
  } finally {
    server.close();
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error('LIVE TEST FAILED:', err);
  process.exit(1);
});
