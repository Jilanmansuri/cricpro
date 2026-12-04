import { PlayerRepository } from '../repositories/PlayerRepository';
import { PlayerAliasRepository } from '../repositories/PlayerAliasRepository';
import { IPlayer } from '../types';
import mongoose from 'mongoose';

export class PlayerMatchingService {
  private playerRepository: PlayerRepository;
  private aliasRepository: PlayerAliasRepository;

  constructor() {
    this.playerRepository = new PlayerRepository();
    this.aliasRepository = new PlayerAliasRepository();
  }

  private getLevenshteinDistance(s1: string, s2: string): number {
    const m = s1.length;
    const n = s2.length;
    const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        if (s1[i - 1] === s2[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1];
        } else {
          dp[i][j] = Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]) + 1;
        }
      }
    }
    return dp[m][n];
  }

  private getSimilarity(s1: string, s2: string): number {
    const clean1 = s1.toLowerCase().trim();
    const clean2 = s2.toLowerCase().trim();
    if (clean1 === clean2) return 1.0;

    const distance = this.getLevenshteinDistance(clean1, clean2);
    const maxLength = Math.max(clean1.length, clean2.length);
    if (maxLength === 0) return 1.0;
    return 1.0 - distance / maxLength;
  }

  private isAbbreviationMatch(abbr: string, full: string): boolean {
    const cleanAbbr = abbr.toLowerCase().trim().replace(/\./g, '');
    const cleanFull = full.toLowerCase().trim().replace(/\./g, '');

    const abbrTokens = cleanAbbr.split(/\s+/);
    const fullTokens = cleanFull.split(/\s+/);

    // Initial abbreviation matching (e.g. VK -> Virat Kohli)
    if (abbrTokens.length === 1 && abbrTokens[0].length === 2 && fullTokens.length === 2) {
      const initials = fullTokens.map(t => t[0]).join('');
      if (abbrTokens[0] === initials) {
        return true;
      }
    }

    if (abbrTokens.length < 2 || fullTokens.length < 2) {
      return false;
    }

    const abbrLastName = abbrTokens[abbrTokens.length - 1];
    const fullLastName = fullTokens[fullTokens.length - 1];

    if (abbrLastName === fullLastName) {
      const abbrFirstChar = abbrTokens[0];
      const fullFirstToken = fullTokens[0];

      if (abbrFirstChar.length === 1 && fullFirstToken.startsWith(abbrFirstChar)) {
        return true;
      }
    }

    return false;
  }

  public async findMatchingPlayer(rawName: string, session?: mongoose.ClientSession, userId?: any): Promise<IPlayer | null> {
    const name = rawName.trim();
    if (!name) return null;
    const lowerName = name.toLowerCase();

    // 1. Exact case-insensitive match (name or fullName)
    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const filter: any = {
      $or: [
        { name: { $regex: new RegExp(`^${escapedName}$`, 'i') } },
        { fullName: { $regex: new RegExp(`^${escapedName}$`, 'i') } }
      ]
    };
    if (userId) filter.createdBy = userId;
    let matchedPlayer = await this.playerRepository.findOne(filter, undefined, session);
    if (matchedPlayer) return matchedPlayer;

    // 2. Direct lookup in aliases
    const aliasEntry = await this.aliasRepository.findOne({ alias: lowerName }, undefined, session);
    if (aliasEntry) {
      matchedPlayer = await this.playerRepository.findById(aliasEntry.playerId, undefined, session);
      if (matchedPlayer && (!userId || (matchedPlayer as any).createdBy?.toString() === userId.toString())) {
        return matchedPlayer;
      }
      if (!matchedPlayer) {
        // If alias points to a non-existent player, delete orphan alias so it doesn't block resolution
        await this.aliasRepository.delete(aliasEntry._id, session).catch(() => {});
      }
    }

    // 3. Search database for strict abbreviation or very high fuzzy match (typo only)
    const allPlayers = await this.playerRepository.find(userId ? { createdBy: userId } : {}, { session });

    for (const player of allPlayers) {
      const playerName = player.name;

      // Abbreviation match: only if last names match exactly and initial matches first token (e.g. 'V Kohli' -> 'Virat Kohli')
      if (this.isAbbreviationMatch(name, playerName) || this.isAbbreviationMatch(playerName, name)) {
        await this.aliasRepository.create({ playerId: player._id, alias: lowerName }, session).catch(() => {});
        return player;
      }

      // Very high similarity (>=0.92) with matching first letter for minor typos
      if (
        name.length > 4 &&
        playerName.length > 4 &&
        name[0].toLowerCase() === playerName[0].toLowerCase() &&
        this.getSimilarity(name, playerName) >= 0.92
      ) {
        await this.aliasRepository.create({ playerId: player._id, alias: lowerName }, session).catch(() => {});
        return player;
      }

      for (const playerAlias of player.aliases) {
        if (
          name.length > 4 &&
          playerAlias.length > 4 &&
          name[0].toLowerCase() === playerAlias[0].toLowerCase() &&
          this.getSimilarity(name, playerAlias) >= 0.92
        ) {
          return player;
        }
      }
    }

    return null;
  }

  public async findOrCreatePlayer(
    name: string,
    metadata?: { country?: string; nationalTeamId?: string; iplTeamId?: string; fullName?: string; allowForeign?: boolean },
    session?: mongoose.ClientSession,
    userId?: any
  ): Promise<IPlayer> {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error('Player name cannot be empty');
    }

    // STRICT DEFENSE: Never allow known non-Indian / opponent players to be created as Indian players (unless IPL franchise squad)
    if (!metadata?.allowForeign) {
      const { isKnownForeignPlayer } = await import('../utils/foreignPlayerGuard');
      if (isKnownForeignPlayer(trimmedName)) {
        throw new Error(`[PlayerMatchingService] Cannot create foreign/opponent player '${trimmedName}' as an Indian player.`);
      }
    }

    const { getCskPlayerProfile } = await import('./NameMappingService');
    const cskProfile = getCskPlayerProfile(trimmedName);

    let player = await this.findMatchingPlayer(trimmedName, session, userId);
    if (!player) {
      player = await this.playerRepository.create({
        name: trimmedName,
        fullName: metadata?.fullName || cskProfile?.fullName || '',
        country: cskProfile?.country || (metadata?.country !== undefined ? metadata.country : 'India'),
        nationalTeamId: cskProfile?.nationalTeamId || (metadata?.nationalTeamId !== undefined ? metadata.nationalTeamId : 'INT_IND'),
        iplTeamId: cskProfile?.iplTeamId || metadata?.iplTeamId || '',
        aliases: [trimmedName],
        createdBy: userId,
      }, session);

      await this.aliasRepository.create({
        playerId: player._id,
        alias: trimmedName.toLowerCase(),
      }, session).catch(() => {});
    } else {
      const existingCskProfile = cskProfile || getCskPlayerProfile(player.name) || getCskPlayerProfile(player.fullName);
      const targetIplTeamId = existingCskProfile ? 'IPL_CSK' : (metadata?.iplTeamId || '');
      const updates: Record<string, any> = {};
      if (targetIplTeamId && player.iplTeamId !== targetIplTeamId) {
        updates.iplTeamId = targetIplTeamId;
      }
      if (existingCskProfile) {
        if (!player.fullName) updates.fullName = existingCskProfile.fullName;
        if (!player.country || (existingCskProfile.country !== 'India' && player.country === 'India')) {
          updates.country = existingCskProfile.country;
        }
        if (!player.nationalTeamId || (existingCskProfile.nationalTeamId !== 'INT_IND' && player.nationalTeamId === 'INT_IND')) {
          updates.nationalTeamId = existingCskProfile.nationalTeamId;
        }
      }
      if (Object.keys(updates).length > 0) {
        await this.playerRepository.update(player._id, updates as any, session).catch(() => {});
        Object.assign(player, updates);
      }
    }
    return player;
  }
}
