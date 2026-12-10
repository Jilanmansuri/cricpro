import api from './api';

export interface PlayerNameMappingItem {
  _id?: string;
  mappingType?: 'player' | 'team';
  sourceName: string;
  rawSourceName: string;
  targetName: string;
  teamTag: string;
  isDefault: boolean;
  isActive: boolean;
}

export const CSK_DEFAULT_TEAM_NAME = 'Chennai Super Kings';
export const CSK_DEFAULT_MASTER_ID = 'IPL_CSK';

export const CSK_PLAYING_XI_ORDER: string[] = [
  'Sanju Samson',
  'Ruturaj Gaikwad',
  'Ayush Mhatre',
  'Dewald Brevis',
  'Shivam Dube',
  'Jamie Overton',
  'Urvil Patel',
  'Anshul Kamboj',
  'Noor Ahmad',
  'Khaleel Ahmed',
  'Akeal Hosein',
];

export const CSK_DEFAULT_BOWLERS: string[] = [
  'Khaleel Ahmed',
  'Anshul Kamboj',
  'Noor Ahmad',
  'Akeal Hosein',
  'Jamie Overton',
  'Shivam Dube',
];

export const DEFAULT_PLAYER_NAME_MAPPINGS: PlayerNameMappingItem[] = [
  { mappingType: 'player', sourceName: 'm darshan', rawSourceName: 'M Darshan', targetName: 'Sanju Samson', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r gautam', rawSourceName: 'R Gautam', targetName: 'Ruturaj Gaikwad', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's khizarb', rawSourceName: 'S Khizarb', targetName: 'Ayush Mhatre', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'd bandile', rawSourceName: 'D Bandile', targetName: 'Dewald Brevis', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a madhav', rawSourceName: 'A Madhav', targetName: 'Shivam Dube', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'j havon', rawSourceName: 'J Havon', targetName: 'Jamie Overton', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r javed', rawSourceName: 'R Javed', targetName: 'Urvil Patel', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's carlisle', rawSourceName: 'S Carlisle', targetName: 'Anshul Kamboj', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k aariz', rawSourceName: 'K Aariz', targetName: 'Noor Ahmad', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a hervin', rawSourceName: 'A Hervin', targetName: 'Khaleel Ahmed', teamTag: 'CSK', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k tariqb', rawSourceName: 'K Tariqb', targetName: 'Akeal Hosein', teamTag: 'CSK', isDefault: true, isActive: true },
  // Gujarat Titans (GT) Squad
  { mappingType: 'player', sourceName: 's gufran', rawSourceName: 'S Gufran', targetName: 'Shubman Gill', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'j barlow', rawSourceName: 'J Barlow', targetName: 'Jos Buttler', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's suyashb', rawSourceName: 'S SuyashB', targetName: 'Sai Sudharsan', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 't bristow', rawSourceName: 'T Bristow', targetName: 'Tom Banton', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'w samarb', rawSourceName: 'W SamarB', targetName: 'Washington Sundar', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'j yugb', rawSourceName: 'J YugB', targetName: 'Jayant Yadav', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'y jatin', rawSourceName: 'Y Jatin', targetName: 'Shahrukh Khan', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'n rudrab', rawSourceName: 'N RudraB', targetName: 'Rahul Tewatia', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'n sarvesh', rawSourceName: 'N Sarvesh', targetName: 'Nishant Sindhu', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a kairavb', rawSourceName: 'A KairavB', targetName: 'Arshad Khan', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a sanket', rawSourceName: 'A Sanket', targetName: 'Manav Suthar', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k rethabile', rawSourceName: 'K Rethabile', targetName: 'Kagiso Rabada', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'r khizar', rawSourceName: 'R Khizar', targetName: 'Rashid Khan', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'm shaanb', rawSourceName: 'M ShaanB', targetName: 'Mohammed Siraj', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'p kunal', rawSourceName: 'P Kunal', targetName: 'Prasidh Krishna', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'l whitmore', rawSourceName: 'L Whitmore', targetName: 'Luke Wood', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'i sanketb', rawSourceName: 'I SanketB', targetName: 'Ishant Sharma', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'k sarveshe', rawSourceName: 'K SarveshE', targetName: 'Sai Kishore', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a darshanc', rawSourceName: 'A DarshanC', targetName: 'Ashok Sharma', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'a kamalb', rawSourceName: 'A KamalB', targetName: 'Gurnoor Brar', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 's rovin', rawSourceName: 'S Rovin', targetName: 'Sherfane Rutherford', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'd faizan', rawSourceName: 'D Faizan', targetName: 'Glenn Phillips', teamTag: 'GT', isDefault: true, isActive: true },
  { mappingType: 'player', sourceName: 'z fletcher', rawSourceName: 'Z Fletcher', targetName: 'Jason Holder', teamTag: 'GT', isDefault: true, isActive: true },
];

export const DEFAULT_TEAM_NAME_MAPPINGS: PlayerNameMappingItem[] = [
  // Chennai Super Kings
  { mappingType: 'team', sourceName: 'chennai', rawSourceName: 'Chennai', targetName: 'Chennai Super Kings', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'csk', rawSourceName: 'CSK', targetName: 'Chennai Super Kings', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'che', rawSourceName: 'CHE', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'chennai lions', rawSourceName: 'Chennai Lions', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'chennai kings', rawSourceName: 'Chennai Kings', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'chennai warriors', rawSourceName: 'Chennai Warriors', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'chepauk', rawSourceName: 'Chepauk', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'super kings', rawSourceName: 'Super Kings', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'madras', rawSourceName: 'Madras', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'madras lions', rawSourceName: 'Madras Lions', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'mds', rawSourceName: 'MDS', targetName: 'Chennai Super Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Mumbai Indians
  { mappingType: 'team', sourceName: 'mumbai', rawSourceName: 'Mumbai', targetName: 'Mumbai Indians', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'mi', rawSourceName: 'MI', targetName: 'Mumbai Indians', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'mum', rawSourceName: 'MUM', targetName: 'Mumbai Indians', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'mumbai champs', rawSourceName: 'Mumbai Champs', targetName: 'Mumbai Indians', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'mumbai warriors', rawSourceName: 'Mumbai Warriors', targetName: 'Mumbai Indians', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'mumbai titans', rawSourceName: 'Mumbai Titans', targetName: 'Mumbai Indians', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Royal Challengers Bengaluru
  { mappingType: 'team', sourceName: 'bangalore', rawSourceName: 'Bangalore', targetName: 'Royal Challengers Bengaluru', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'bengaluru', rawSourceName: 'Bengaluru', targetName: 'Royal Challengers Bengaluru', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'rcb', rawSourceName: 'RCB', targetName: 'Royal Challengers Bengaluru', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'blr', rawSourceName: 'BLR', targetName: 'Royal Challengers Bengaluru', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'royal challengers bangalore', rawSourceName: 'Royal Challengers Bangalore', targetName: 'Royal Challengers Bengaluru', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'bangalore challengers', rawSourceName: 'Bangalore Challengers', targetName: 'Royal Challengers Bengaluru', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'bangalore blasters', rawSourceName: 'Bangalore Blasters', targetName: 'Royal Challengers Bengaluru', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Kolkata Knight Riders
  { mappingType: 'team', sourceName: 'kolkata', rawSourceName: 'Kolkata', targetName: 'Kolkata Knight Riders', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'kkr', rawSourceName: 'KKR', targetName: 'Kolkata Knight Riders', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'kol', rawSourceName: 'KOL', targetName: 'Kolkata Knight Riders', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'kolkata knights', rawSourceName: 'Kolkata Knights', targetName: 'Kolkata Knight Riders', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'kolkata riders', rawSourceName: 'Kolkata Riders', targetName: 'Kolkata Knight Riders', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Delhi Capitals
  { mappingType: 'team', sourceName: 'delhi', rawSourceName: 'Delhi', targetName: 'Delhi Capitals', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'dc', rawSourceName: 'DC', targetName: 'Delhi Capitals', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'del', rawSourceName: 'DEL', targetName: 'Delhi Capitals', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'dd', rawSourceName: 'DD', targetName: 'Delhi Capitals', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'delhi daredevils', rawSourceName: 'Delhi Daredevils', targetName: 'Delhi Capitals', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'delhi devils', rawSourceName: 'Delhi Devils', targetName: 'Delhi Capitals', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Sunrisers Hyderabad
  { mappingType: 'team', sourceName: 'hyderabad', rawSourceName: 'Hyderabad', targetName: 'Sunrisers Hyderabad', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'srh', rawSourceName: 'SRH', targetName: 'Sunrisers Hyderabad', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'hyd', rawSourceName: 'HYD', targetName: 'Sunrisers Hyderabad', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'hyderabad eagles', rawSourceName: 'Hyderabad Eagles', targetName: 'Sunrisers Hyderabad', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Rajasthan Royals
  { mappingType: 'team', sourceName: 'rajasthan', rawSourceName: 'Rajasthan', targetName: 'Rajasthan Royals', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'rr', rawSourceName: 'RR', targetName: 'Rajasthan Royals', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'raj', rawSourceName: 'RAJ', targetName: 'Rajasthan Royals', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'jaipur', rawSourceName: 'Jaipur', targetName: 'Rajasthan Royals', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Punjab Kings
  { mappingType: 'team', sourceName: 'punjab', rawSourceName: 'Punjab', targetName: 'Punjab Kings', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'pbks', rawSourceName: 'PBKS', targetName: 'Punjab Kings', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'kxip', rawSourceName: 'KXIP', targetName: 'Punjab Kings', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'pun', rawSourceName: 'PUN', targetName: 'Punjab Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'kings xi punjab', rawSourceName: 'Kings XI Punjab', targetName: 'Punjab Kings', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'punjab lions', rawSourceName: 'Punjab Lions', targetName: 'Punjab Kings', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Gujarat Titans
  { mappingType: 'team', sourceName: 'gujarat', rawSourceName: 'Gujarat', targetName: 'Gujarat Titans', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'gt', rawSourceName: 'GT', targetName: 'Gujarat Titans', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'guj', rawSourceName: 'GUJ', targetName: 'Gujarat Titans', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'gujarat giants', rawSourceName: 'Gujarat Giants', targetName: 'Gujarat Titans', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'gujarat lions', rawSourceName: 'Gujarat Lions', targetName: 'Gujarat Titans', teamTag: 'WCC2', isDefault: true, isActive: true },
  // Lucknow Super Giants
  { mappingType: 'team', sourceName: 'lucknow', rawSourceName: 'Lucknow', targetName: 'Lucknow Super Giants', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'lsg', rawSourceName: 'LSG', targetName: 'Lucknow Super Giants', teamTag: 'IPL', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'lck', rawSourceName: 'LCK', targetName: 'Lucknow Super Giants', teamTag: 'WCC2', isDefault: true, isActive: true },
  { mappingType: 'team', sourceName: 'lucknow giants', rawSourceName: 'Lucknow Giants', targetName: 'Lucknow Super Giants', teamTag: 'WCC2', isDefault: true, isActive: true },
];

export const ALL_DEFAULT_MAPPINGS: PlayerNameMappingItem[] = [
  ...DEFAULT_PLAYER_NAME_MAPPINGS,
  ...DEFAULT_TEAM_NAME_MAPPINGS,
];

export const normalizePlayerKey = (raw: string): string => {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/[.\-_]/g, ' ').replace(/\s+/g, ' ').toLowerCase();
};

export const buildMappingLookup = (
  mappings: PlayerNameMappingItem[] = DEFAULT_PLAYER_NAME_MAPPINGS
): Map<string, string> => {
  const lookup = new Map<string, string>();
  for (const def of DEFAULT_PLAYER_NAME_MAPPINGS) {
    lookup.set(normalizePlayerKey(def.rawSourceName), def.targetName);
  }
  for (const item of mappings) {
    if (item.mappingType === 'team') continue;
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

export const buildTeamMappingLookup = (
  mappings: PlayerNameMappingItem[] = DEFAULT_TEAM_NAME_MAPPINGS
): Map<string, string> => {
  const lookup = new Map<string, string>();
  for (const def of DEFAULT_TEAM_NAME_MAPPINGS) {
    lookup.set(normalizePlayerKey(def.rawSourceName), def.targetName);
  }
  for (const item of mappings) {
    if (item.mappingType !== 'team') continue;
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
  if (trimmed.includes('/')) {
    return trimmed
      .split('/')
      .map((part) => resolveMappedPlayerName(part.trim(), lookup))
      .filter(Boolean)
      .join(' / ');
  }
  const suffixMatch = trimmed.match(/^(.*?)(\s*\((?:c|wk|vc|c\s*&\s*wk)\))$/i);
  const baseName = suffixMatch ? suffixMatch[1].trim() : trimmed;
  const key = normalizePlayerKey(baseName);
  const mapped = lookup.get(key);
  if (mapped) return mapped;
  const canonicalMatch = CSK_PLAYING_XI_ORDER.find((n) => n.toLowerCase() === baseName.toLowerCase());
  return canonicalMatch || trimmed;
};

export const resolveMappedTeamName = (
  rawName: string,
  teamLookup: Map<string, string>
): string => {
  if (!rawName || typeof rawName !== 'string') return rawName || '';
  const trimmed = rawName.trim();
  if (!trimmed) return '';
  const direct = teamLookup.get(normalizePlayerKey(trimmed));
  if (direct) return direct;
  const stripped = trimmed
    .replace(/\b(?:cricket\s*team|cricket\s*club|1st\s*innings|2nd\s*innings|innings\s*[12]|batting|bowling)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripped) {
    const mapped = teamLookup.get(normalizePlayerKey(stripped));
    if (mapped) return mapped;
  }
  return trimmed;
};

export const replaceMappedNamesInText = (
  text: string,
  lookup: Map<string, string>
): string => {
  if (!text || typeof text !== 'string' || lookup.size === 0) return text || '';

  const replacementOrPreserveMap = new Map<string, string>();
  for (const [sourceKey, targetVal] of lookup.entries()) {
    if (sourceKey) replacementOrPreserveMap.set(sourceKey, targetVal);
    if (targetVal) {
      const normalizedTarget = normalizePlayerKey(targetVal);
      if (normalizedTarget && !replacementOrPreserveMap.has(normalizedTarget)) {
        replacementOrPreserveMap.set(normalizedTarget, targetVal);
      }
    }
  }

  const sorted = Array.from(replacementOrPreserveMap.keys())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (sorted.length === 0) return text;

  const patternParts = sorted.map((key) => {
    const tokens = key.split(' ').map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return tokens.join('\\.?\\s+');
  });

  const combinedRegex = new RegExp(
    `(^|[^A-Za-z0-9])(${patternParts.join('|')})(?![A-Za-z0-9])`,
    'gi'
  );

  return text.replace(combinedRegex, (_fullMatch, prefix: string, matched: string) => {
    const normalized = normalizePlayerKey(matched);
    return `${prefix}${replacementOrPreserveMap.get(normalized) || matched}`;
  });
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
  return ALL_DEFAULT_MAPPINGS;
};

export const upsertNameMapping = async (
  sourceName: string,
  targetName: string,
  teamTag = 'Custom',
  mappingType: 'player' | 'team' = 'player'
): Promise<any> => {
  const res = await api.post('/players/name-mappings', {
    mappingType,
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

export const KNOWN_FULL_NAMES: Record<string, string> = {
  'a sharma': 'Abhishek Sharma',
  's samson': 'Sanju Samson',
  's gill': 'Shubman Gill',
  's yadav': 'Suryakumar Yadav',
  'r gaikwad': 'Ruturaj Gaikwad',
  'h pandya': 'Hardik Pandya',
  'a patel': 'Axar Patel',
  'arshdeep': 'Arshdeep Singh',
  'j bumrah': 'Jasprit Bumrah',
  'm siraj': 'Mohammed Siraj',
  'y kuldeep': 'Kuldeep Yadav',
  'k yadav': 'Kuldeep Yadav',
  'r pant': 'Rishabh Pant',
  'v kohli': 'Virat Kohli',
  'rohit': 'Rohit Sharma',
  'r sharma': 'Rohit Sharma',
  'y jaiswal': 'Yashasvi Jaiswal',
  's dube': 'Shivam Dube',
  'k rahul': 'KL Rahul',
  'kl rahul': 'KL Rahul',
  'r jadeja': 'Ravindra Jadeja',
  'k pandya': 'Krunal Pandya',
  'r ashwin': 'Ravichandran Ashwin',
  'kuldeep': 'Kuldeep Yadav',
  'y chahal': 'Yuzvendra Chahal',
  'm shami': 'Mohammed Shami',
  'b kumar': 'Bhuvneshwar Kumar',
  'd chahar': 'Deepak Chahar',
  'r rinku': 'Rinku Singh',
  'rinku': 'Rinku Singh',
  's iyer': 'Shreyas Iyer',
  'v iyer': 'Venkatesh Iyer',
  't varma': 'Tilak Varma',
  'w sundar': 'Washington Sundar',
  'q de kock': 'Quinton de Kock',
  'h klaasen': 'Heinrich Klaasen',
  'd miller': 'David Miller',
  'k rabada': 'Kagiso Rabada',
  'a nortje': 'Anrich Nortje',
  't stubbs': 'Tristan Stubbs',
  'm jansen': 'Marco Jansen',
  'g coetzee': 'Gerald Coetzee',
  't bavuma': 'Temba Bavuma',
  'a markram': 'Aiden Markram',
  'k maharaj': 'Keshav Maharaj',
  'l ngidi': 'Lungi Ngidi',
  'd brevis': 'Dewald Brevis',
  'n ahmad': 'Noor Ahmad',
  'k ahmed': 'Khaleel Ahmed',
  'j overton': 'Jamie Overton',
  'u patel': 'Urvil Patel',
  'a kamboj': 'Anshul Kamboj',
  'a mhatre': 'Ayush Mhatre',
  'a hosein': 'Akeal Hosein',
  'j buttler': 'Jos Buttler',
  's sudharsan': 'Sai Sudharsan',
  'r khan': 'Rashid Khan',
  'p krishna': 'Prasidh Krishna',
  'i sharma': 'Ishant Sharma',
  'l wood': 'Luke Wood',
  't banton': 'Tom Banton',
  'j yadav': 'Jayant Yadav',
  'r tewatia': 'Rahul Tewatia',
  's kishore': 'Sai Kishore',
  'n sindhu': 'Nishant Sindhu',
  'm suthar': 'Manav Suthar',
  's rutherford': 'Sherfane Rutherford',
  'g phillips': 'Glenn Phillips',
  'j holder': 'Jason Holder',
};

export const getDisplayPlayerName = (player: { name?: string; fullName?: string } | string | null | undefined): string => {
  if (!player) return 'Player';
  if (typeof player === 'string') {
    const key = player.trim().toLowerCase();
    return KNOWN_FULL_NAMES[key] || player;
  }
  if (player.fullName && typeof player.fullName === 'string' && player.fullName.trim().length > 0) {
    return player.fullName.trim();
  }
  const rawName = (player.name || '').trim();
  const key = rawName.toLowerCase();
  if (KNOWN_FULL_NAMES[key]) return KNOWN_FULL_NAMES[key];
  return rawName || 'Player';
};

export const applyMappingsToExistingPlayers = async (): Promise<any> => {
  const res = await api.post('/players/name-mappings/apply-existing');
  return res.data;
};
