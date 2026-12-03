import api from './api';

export interface PlayerNameMappingItem {
  _id?: string;
  sourceName: string;
  rawSourceName: string;
  targetName: string;
  teamTag: string;
  isDefault: boolean;
  isActive: boolean;
}

export const DEFAULT_PLAYER_NAME_MAPPINGS: PlayerNameMappingItem[] = [
  { sourceName: 'm darshan', rawSourceName: 'M Darshan', targetName: 'Sanju Samson', teamTag: 'CSK', isDefault: true, isActive: true },
  { sourceName: 'r gautam', rawSourceName: 'R Gautam', targetName: 'Ruturaj Gaikwad', teamTag: 'CSK', isDefault: true, isActive: true },
  { sourceName: 's khizarb', rawSourceName: 'S Khizarb', targetName: 'Ayush Mhatre', teamTag: 'CSK', isDefault: true, isActive: true },
  { sourceName: 'd bandile', rawSourceName: 'D Bandile', targetName: 'Dewald Brevis', teamTag: 'CSK', isDefault: true, isActive: true },
  { sourceName: 'a madhav', rawSourceName: 'A Madhav', targetName: 'Shivam Dube', teamTag: 'CSK', isDefault: true, isActive: true },
  { sourceName: 'j havon', rawSourceName: 'J Havon', targetName: 'Jamie Overton', teamTag: 'CSK', isDefault: true, isActive: true },
  { sourceName: 'r javed', rawSourceName: 'R Javed', targetName: 'Urvil Patel', teamTag: 'CSK', isDefault: true, isActive: true },
  { sourceName: 's carlisle', rawSourceName: 'S Carlisle', targetName: 'Anshul Kamboj', teamTag: 'CSK', isDefault: true, isActive: true },
  { sourceName: 'k aariz', rawSourceName: 'K Aariz', targetName: 'Noor Ahmad', teamTag: 'CSK', isDefault: true, isActive: true },
  { sourceName: 'a hervin', rawSourceName: 'A Hervin', targetName: 'Khaleel Ahmed', teamTag: 'CSK', isDefault: true, isActive: true },
  { sourceName: 'k tariqb', rawSourceName: 'K Tariqb', targetName: 'Akeal Hosein', teamTag: 'CSK', isDefault: true, isActive: true },
];

export const normalizePlayerKey = (raw: string): string => {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/\./g, ' ').replace(/\s+/g, ' ').toLowerCase();
};

export const buildMappingLookup = (
  mappings: PlayerNameMappingItem[] = DEFAULT_PLAYER_NAME_MAPPINGS
): Map<string, string> => {
  const lookup = new Map<string, string>();
  for (const def of DEFAULT_PLAYER_NAME_MAPPINGS) {
    lookup.set(normalizePlayerKey(def.rawSourceName), def.targetName);
  }
  for (const item of mappings) {
    const key = normalizePlayerKey(item.sourceName || item.rawSourceName);
    if (!key) continue;
    if (item.isActive === false) {
      lookup.delete(key);
    } else {
      lookup.set(key, item.targetName);
    }
  }
  return lookup;
};

export const resolveMappedPlayerName = (
  rawName: string,
  lookup: Map<string, string>
): string => {
  if (!rawName || typeof rawName !== 'string') return rawName || '';
  const trimmed = rawName.trim();
  if (!trimmed) return '';
  const suffixMatch = trimmed.match(/^(.*?)(\s*\((?:c|wk|c\s*&\s*wk)\))$/i);
  const baseName = suffixMatch ? suffixMatch[1].trim() : trimmed;
  const key = normalizePlayerKey(baseName);
  return lookup.get(key) || trimmed;
};

export const replaceMappedNamesInText = (
  text: string,
  lookup: Map<string, string>
): string => {
  if (!text || typeof text !== 'string') return text || '';
  let updated = text;
  const sorted = Array.from(lookup.entries()).sort((a, b) => b[0].length - a[0].length);
  for (const [sourceKey, targetName] of sorted) {
    if (!sourceKey) continue;
    const tokens = sourceKey.split(' ').map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const regex = new RegExp(`(?<![A-Za-z0-9])${tokens.join('\\.?\\s+')}(?![A-Za-z0-9])`, 'gi');
    updated = updated.replace(regex, targetName);
  }
  return updated;
};

export const fetchNameMappings = async (): Promise<PlayerNameMappingItem[]> => {
  try {
    const res = await api.get('/players/name-mappings');
    if (res.data?.success && Array.isArray(res.data.data)) {
      return res.data.data;
    }
  } catch (err) {
    console.warn('Could not fetch remote name mappings, using built-in defaults:', err);
  }
  return DEFAULT_PLAYER_NAME_MAPPINGS;
};

export const upsertNameMapping = async (
  sourceName: string,
  targetName: string,
  teamTag = 'Custom'
): Promise<any> => {
  const res = await api.post('/players/name-mappings', {
    sourceName,
    targetName,
    teamTag,
  });
  return res.data;
};

export const deleteNameMapping = async (id: string): Promise<any> => {
  const res = await api.delete(`/players/name-mappings/${id}`);
  return res.data;
};

export const applyMappingsToExistingPlayers = async (): Promise<any> => {
  const res = await api.post('/players/name-mappings/apply-existing');
  return res.data;
};
