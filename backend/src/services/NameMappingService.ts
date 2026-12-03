import { Types } from 'mongoose';
import { PlayerNameMapping } from '../models/PlayerNameMapping';

export interface NameMappingEntry {
  _id?: string;
  sourceName: string;
  rawSourceName: string;
  targetName: string;
  teamTag: string;
  isDefault: boolean;
  isActive: boolean;
}

/**
 * Built-in WCC2 -> Real Player Name mappings (always active even before DB seeding).
 * User-defined rules in MongoDB override or extend these defaults seamlessly.
 */
export const DEFAULT_PLAYER_NAME_MAPPINGS: Array<{
  rawSourceName: string;
  targetName: string;
  teamTag: string;
}> = [
  // Updated Chennai Super Kings (CSK 2026) WCC2 Playing XI
  { rawSourceName: 'M Darshan', targetName: 'Sanju Samson', teamTag: 'CSK' },
  { rawSourceName: 'R Gautam', targetName: 'Ruturaj Gaikwad', teamTag: 'CSK' },
  { rawSourceName: 'S Khizarb', targetName: 'Ayush Mhatre', teamTag: 'CSK' },
  { rawSourceName: 'D Bandile', targetName: 'Dewald Brevis', teamTag: 'CSK' },
  { rawSourceName: 'A Madhav', targetName: 'Shivam Dube', teamTag: 'CSK' },
  { rawSourceName: 'J Havon', targetName: 'Jamie Overton', teamTag: 'CSK' },
  { rawSourceName: 'R Javed', targetName: 'Urvil Patel', teamTag: 'CSK' },
  { rawSourceName: 'S Carlisle', targetName: 'Anshul Kamboj', teamTag: 'CSK' },
  { rawSourceName: 'K Aariz', targetName: 'Noor Ahmad', teamTag: 'CSK' },
  { rawSourceName: 'A Hervin', targetName: 'Khaleel Ahmed', teamTag: 'CSK' },
  { rawSourceName: 'K Tariqb', targetName: 'Akeal Hosein', teamTag: 'CSK' },
];

export class NameMappingService {
  /**
   * Normalize a player name for resilient lookup:
   * - trims whitespace
   * - strips dots (e.g. "M. Darshan" -> "m darshan")
   * - collapses internal multiple spaces
   * - lowercases
   */
  public static normalizeKey(raw: string): string {
    if (!raw || typeof raw !== 'string') return '';
    return raw
      .trim()
      .replace(/\./g, ' ')
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  private static escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Build merged lookup map (Built-in defaults + Global DB rules + User DB rules).
   */
  public async getMergedMappings(userId?: any): Promise<{
    lookup: Map<string, string>;
    entries: NameMappingEntry[];
  }> {
    const lookup = new Map<string, string>();
    const entriesByKey = new Map<string, NameMappingEntry>();

    // 1. Built-in defaults
    for (const def of DEFAULT_PLAYER_NAME_MAPPINGS) {
      const key = NameMappingService.normalizeKey(def.rawSourceName);
      if (!key) continue;
      lookup.set(key, def.targetName);
      entriesByKey.set(key, {
        sourceName: key,
        rawSourceName: def.rawSourceName,
        targetName: def.targetName,
        teamTag: def.teamTag,
        isDefault: true,
        isActive: true,
      });
    }

    // 2. Database mappings (if DB connected)
    try {
      const orFilters: any[] = [{ createdBy: null }, { createdBy: { $exists: false } }];
      if (userId && Types.ObjectId.isValid(String(userId))) {
        orFilters.push({ createdBy: new Types.ObjectId(String(userId)) });
      }

      const dbDocs = await PlayerNameMapping.find({
        $or: orFilters,
      })
        .sort({ createdBy: 1, updatedAt: -1 })
        .lean();

      for (const doc of dbDocs) {
        const key = NameMappingService.normalizeKey(doc.sourceName || doc.rawSourceName);
        if (!key) continue;

        if (doc.isActive === false) {
          lookup.delete(key);
        } else {
          lookup.set(key, doc.targetName);
        }

        entriesByKey.set(key, {
          _id: doc._id.toString(),
          sourceName: key,
          rawSourceName: doc.rawSourceName,
          targetName: doc.targetName,
          teamTag: doc.teamTag || 'Custom',
          isDefault: Boolean(doc.isDefault),
          isActive: doc.isActive !== false,
        });
      }
    } catch {
      // Safe fallback to built-in defaults when running in unit tests / offline mode
    }

    return {
      lookup,
      entries: Array.from(entriesByKey.values()),
    };
  }

  /**
   * Resolve a single raw player name against the lookup map.
   */
  public resolveName(rawName: string | null | undefined, lookup: Map<string, string>): string {
    if (!rawName || typeof rawName !== 'string') return rawName || '';
    const trimmed = rawName.trim();
    if (!trimmed) return '';

    // Strip optional (c) / (wk) suffixes temporarily during lookup while preserving clean name
    const suffixMatch = trimmed.match(/^(.*?)(\s*\((?:c|wk|c\s*&\s*wk)\))$/i);
    const baseName = suffixMatch ? suffixMatch[1].trim() : trimmed;
    const key = NameMappingService.normalizeKey(baseName);

    const mapped = lookup.get(key);
    if (mapped) {
      return mapped;
    }
    return trimmed;
  }

  /**
   * Replace any mapped player names occurring inside dismissal text, results, or milestone strings.
   * E.g. "c M Darshan b K Aariz" -> "c Sanju Samson b Noor Ahmad".
   */
  public replaceNamesInText(text: string | null | undefined, lookup: Map<string, string>): string {
    if (!text || typeof text !== 'string') return text || '';
    let updated = text;

    // Sort longest keys first to prevent partial replacements
    const sortedEntries = Array.from(lookup.entries()).sort((a, b) => b[0].length - a[0].length);
    for (const [sourceKey, targetName] of sortedEntries) {
      if (!sourceKey) continue;
      // Allow optional periods and flexible spaces between tokens (e.g. "M. Darshan" or "M Darshan")
      const tokens = sourceKey.split(' ').map(t => NameMappingService.escapeRegex(t));
      const pattern = new RegExp(`(?<![A-Za-z0-9])${tokens.join('\\.?\\s+')}(?![A-Za-z0-9])`, 'gi');
      updated = updated.replace(pattern, targetName);
    }

    return updated;
  }

  /**
   * Automatically convert all left-side names to right-side names across an entire scorecard/save payload.
   */
  public async applyMappingsToPayload(payload: any, userId?: any): Promise<{
    payload: any;
    replacedCount: number;
    replacements: Array<{ from: string; to: string }>;
  }> {
    if (!payload || typeof payload !== 'object') {
      return { payload, replacedCount: 0, replacements: [] };
    }

    const { lookup } = await this.getMergedMappings(userId);
    let replacedCount = 0;
    const replacementSet = new Map<string, string>();

    const mapName = (raw: any): any => {
      if (typeof raw !== 'string' || !raw.trim()) return raw;
      const mapped = this.resolveName(raw, lookup);
      if (mapped !== raw.trim()) {
        replacedCount++;
        replacementSet.set(raw.trim(), mapped);
      }
      return mapped;
    };

    const mapText = (raw: any): any => {
      if (typeof raw !== 'string' || !raw.trim()) return raw;
      const mapped = this.replaceNamesInText(raw, lookup);
      if (mapped !== raw) {
        replacedCount++;
      }
      return mapped;
    };

    const mapBatter = (b: any) => {
      if (!b || typeof b !== 'object') return b;
      return {
        ...b,
        name: mapName(b.name),
        bowler: b.bowler ? mapName(b.bowler) : b.bowler,
        fielder: b.fielder ? mapName(b.fielder) : b.fielder,
        dismissalText: b.dismissalText ? mapText(b.dismissalText) : b.dismissalText,
        outStatus: b.outStatus ? mapText(b.outStatus) : b.outStatus,
      };
    };

    const mapBowler = (bw: any) => {
      if (!bw || typeof bw !== 'object') return bw;
      return {
        ...bw,
        name: mapName(bw.name),
      };
    };

    const clone: any = { ...payload };

    if (clone.match && typeof clone.match === 'object') {
      clone.match = {
        ...clone.match,
        playerOfMatch: clone.match.playerOfMatch ? mapName(clone.match.playerOfMatch) : clone.match.playerOfMatch,
      };
    }

    if (clone.matchInfo && typeof clone.matchInfo === 'object') {
      clone.matchInfo = {
        ...clone.matchInfo,
        mvp: clone.matchInfo.mvp ? mapName(clone.matchInfo.mvp) : clone.matchInfo.mvp,
        result: clone.matchInfo.result ? mapText(clone.matchInfo.result) : clone.matchInfo.result,
      };
    }

    if (Array.isArray(clone.innings)) {
      clone.innings = clone.innings.map((inn: any) => ({
        ...inn,
        batters: Array.isArray(inn.batters) ? inn.batters.map(mapBatter) : inn.batters,
        bowlers: Array.isArray(inn.bowlers) ? inn.bowlers.map(mapBowler) : inn.bowlers,
        fallOfWickets: Array.isArray(inn.fallOfWickets)
          ? inn.fallOfWickets.map((fow: any) => ({
              ...fow,
              batter: fow.batter ? mapName(fow.batter) : fow.batter,
            }))
          : inn.fallOfWickets,
        partnerships: Array.isArray(inn.partnerships)
          ? inn.partnerships.map((p: any) => ({
              ...p,
              batter1: p.batter1 ? mapName(p.batter1) : p.batter1,
              batter2: p.batter2 ? mapName(p.batter2) : p.batter2,
            }))
          : inn.partnerships,
      }));
    }

    for (const key of ['teamABatting', 'teamBBatting', 'myTeamBatting']) {
      if (Array.isArray(clone[key])) {
        clone[key] = clone[key].map(mapBatter);
      }
    }

    for (const key of ['teamABowling', 'teamBBowling', 'myTeamBowling']) {
      if (Array.isArray(clone[key])) {
        clone[key] = clone[key].map(mapBowler);
      }
    }

    return {
      payload: clone,
      replacedCount,
      replacements: Array.from(replacementSet.entries()).map(([from, to]) => ({ from, to })),
    };
  }
}

export default NameMappingService;
