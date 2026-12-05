import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import { Match } from '../models/Match';
import { Player } from '../models/Player';
import { Team } from '../models/Team';
import { PlayerMatchStats } from '../models/PlayerMatchStats';
import { CareerStats } from '../models/CareerStats';
import { PlayerAlias } from '../models/PlayerAlias';
import { StatsService } from '../services/StatsService';
import { cacheManager } from '../utils/cacheManager';

async function cleanupIplMappingArtifacts() {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/cricpro');

  // 1. Clean repeated "Chennai Super Kings ... Rajas" result strings on existing IPL matches
  const resultFixes: Array<{ id: string; result: string }> = [
    { id: '6b1280992e137c8b82fb6703', result: 'Chennai Super Kings won by 10 wickets' },
    { id: '6b129f0f209df3b379d09308', result: 'Chennai Super Kings won by 6 wickets' },
    { id: '6b12f0804de45b21e73b3c93', result: 'Chennai Super Kings won by 241 runs' },
  ];
  for (const fix of resultFixes) {
    const res = await Match.updateOne({ _id: fix.id }, { $set: { result: fix.result } });
    console.log(`Match ${fix.id} result cleanup: modified=${res.modifiedCount}`);
  }

  // 2. Fix lowercase "dewald brevis" -> "Dewald Brevis"
  const brevisDocs = await Player.find({ name: /^dewald brevis$/i });
  for (const b of brevisDocs) {
    if (b.name !== 'Dewald Brevis') {
      b.name = 'Dewald Brevis';
      b.fullName = 'Dewald Brevis';
      if (!b.aliases.includes('Dewald Brevis')) b.aliases.push('Dewald Brevis');
      await b.save();
      await PlayerMatchStats.updateMany({ playerId: b._id }, { $set: { playerName: 'Dewald Brevis' } });
      await CareerStats.updateMany({ playerId: b._id }, { $set: { playerName: 'Dewald Brevis' } });
      console.log(`Normalized Dewald Brevis player ${b._id}`);
    }
  }

  // 3. Remove garbage slash-joined combined fielder players and credit actual individual CSK players
  const statsService = new StatsService();
  const garbageDocs = await Player.find({ name: { $regex: /\// } });
  const cskTeams = await Team.find({ $or: [{ teamId: 'IPL_CSK' }, { name: /chennai\s+super\s+kings/i }] });

  for (const g of garbageDocs) {
    const pmsList = await PlayerMatchStats.find({ playerId: g._id });
    for (const pms of pmsList) {
      const parts = g.name.split('/').map((s) => s.trim().toLowerCase()).filter(Boolean);
      for (const rawPart of parts) {
        const mappedName =
          rawPart === 'a hervin' ? 'Khaleel Ahmed' :
          rawPart === 'k aariz' ? 'Noor Ahmad' :
          rawPart === 'r javed' ? 'Urvil Patel' :
          rawPart === 'm darshan' ? 'Sanju Samson' :
          rawPart === 'k tariqb' ? 'Akeal Hosein' :
          null;
        if (!mappedName) continue;
        const realPlayer = await Player.findOne({
          $or: [
            { name: { $regex: new RegExp(`^${mappedName}$`, 'i') } },
            { fullName: { $regex: new RegExp(`^${mappedName}$`, 'i') } },
          ],
        });
        if (realPlayer) {
          const targetPms = await PlayerMatchStats.findOne({ matchId: pms.matchId, playerId: realPlayer._id });
          if (targetPms && (pms.fielding?.runOuts || 0) > 0) {
            targetPms.fielding = {
              catches: targetPms.fielding?.catches || 0,
              stumpings: targetPms.fielding?.stumpings || 0,
              runOuts: (targetPms.fielding?.runOuts || 0) + (pms.fielding?.runOuts || 0),
            };
            await targetPms.save();
            await statsService.recalculatePlayerCareer(realPlayer._id as any);
          }
        }
      }
    }

    await PlayerMatchStats.deleteMany({ playerId: g._id });
    await CareerStats.deleteMany({ playerId: g._id });
    await PlayerAlias.deleteMany({ playerId: g._id });
    for (const t of cskTeams) {
      t.players = (t.players || []).filter((id: any) => id.toString() !== g._id.toString()) as any;
      await t.save();
    }
    await Player.deleteOne({ _id: g._id });
    console.log(`Removed garbage combined player: ${g.name}`);
  }

  cacheManager.invalidateAllStats();
  await mongoose.disconnect();
  console.log('Cleanup completed cleanly.');
}

cleanupIplMappingArtifacts()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Cleanup failed:', err);
    process.exit(1);
  });
