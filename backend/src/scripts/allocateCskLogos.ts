import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import { syncCskSquadTeamAssignments, CSK_SQUAD_PLAYER_PROFILES } from '../services/NameMappingService';
import { Player } from '../models/Player';

async function allocateCskLogos() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/cricpro';
  console.log('Connecting to MongoDB...');
  await mongoose.connect(mongoUri);

  const result = await syncCskSquadTeamAssignments();
  console.log(`CSK Logo Allocation complete: ${result.updatedPlayers} players updated, ${result.updatedTeams} teams updated.`);

  const namesRegex = new RegExp(
    `^(${CSK_SQUAD_PLAYER_PROFILES.flatMap((p) => [p.fullName, ...p.aliases]).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`,
    'i'
  );
  const cskPlayers = await Player.find({
    $or: [{ name: namesRegex }, { fullName: namesRegex }, { iplTeamId: 'IPL_CSK' }],
  }).select('name fullName country nationalTeamId iplTeamId');

  for (const p of cskPlayers) {
    console.log(`- ${p.name} | fullName: ${p.fullName || '-'} | country: ${p.country} | nat: ${p.nationalTeamId} | ipl: ${p.iplTeamId}`);
  }

  await mongoose.disconnect();
}

allocateCskLogos()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('CSK Logo Allocation failed:', err);
    process.exit(1);
  });
