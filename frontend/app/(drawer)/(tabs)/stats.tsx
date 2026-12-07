import React, { useState, useCallback, useRef, useMemo } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity, ScrollView, Animated, RefreshControl } from 'react-native';
import { useTheme } from '../../../components/Theme';
import Card from '../../../components/Card';
import Avatar from '../../../components/Avatar';
import api from '../../../services/api';
import { useFocusEffect, useRouter } from 'expo-router';
import TeamLogo from '../../../components/TeamLogo';
import { clientCache } from '../../../services/cache';
import { getDisplayPlayerName } from '../../../services/nameMappingService';
import {
  calcStrikeRate,
  calcBattingAvg,
  calcEconomy,
  toBalls,
  formatMatchDate,
  extractPlayerRouteId,
} from '../../../utils/cricketStats';
import { ErrorStateView, EmptyStateView, ListSkeletonGroup } from '../../../components/StateViews';

const BATTING_FILTERS = ['Runs', 'Innings', 'Highest Score', 'Average', 'Strike Rate', '100s', '50s', 'Fastest 50', 'Fastest 100', 'Sixes', 'Fours', 'MVPs', '⭐ Ranking'];
const BOWLING_FILTERS = ['Wickets', 'Best Bowling', 'Innings', 'Economy', 'Average', '5W Haul', 'Hat-tricks', 'Maidens', 'MVPs', '⭐ Ranking'];
const FIELDING_FILTERS = ['Catches', 'Run Outs', 'Stumpings', 'Total Dismissals'];

export default function StatsLeaderboardTab() {
  const router = useRouter();
  const { colors, isDarkMode } = useTheme();
  const [activeTab, setActiveTab] = useState<'batting' | 'bowling' | 'fielding'>('batting');
  const [selectedDivision, setSelectedDivision] = useState<'all' | 'international' | 'ipl'>('all');
  const [selectedFormat, setSelectedFormat] = useState<'all' | 'T20' | 'ODI'>('all');

  const [scrollY] = useState(() => new Animated.Value(0));
  const flatListRef = useRef<any>(null);
  const [headerHeight, setHeaderHeight] = useState(255);

  const clampedScroll = useMemo(
    () => Animated.diffClamp(scrollY, 0, Math.max(headerHeight, 200)),
    [scrollY, headerHeight]
  );

  const headerTranslateY = useMemo(
    () =>
      clampedScroll.interpolate({
        inputRange: [0, Math.max(headerHeight, 200)],
        outputRange: [0, -Math.max(headerHeight, 200)],
        extrapolate: 'clamp',
      }),
    [clampedScroll, headerHeight]
  );

  const initialLb =
    clientCache.get<{ topBatsmen: any[]; topBowlers: any[]; topFielders?: any[]; topFastestFifties?: any[]; topFastestHundreds?: any[]; topBestBowling?: any[]; topMvps?: any[] }>('leaderboard_all_all', true) ||
    clientCache.get<any>('leaderboard_all', true);
  const initialRank = clientCache.get<{ topBatters: any[]; topBowlers: any[]; topAllRounders: any[] }>('rankings_T20_career_recent_10', true) ||
    clientCache.get<{ topBatters: any[]; topBowlers: any[]; topAllRounders: any[] }>('rankings_T20_career_10', true);

  const [isLoading, setIsLoading] = useState(!initialLb);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<{
    topBatsmen: any[];
    topBowlers: any[];
    topFielders: any[];
    topFastestFifties?: any[];
    topFastestHundreds?: any[];
    topBestBowling?: any[];
    topMvps?: any[];
  }>(
    initialLb
      ? {
          ...initialLb,
          topBatsmen: initialLb.topBatsmen || [],
          topBowlers: initialLb.topBowlers || [],
          topFielders: initialLb.topFielders || [],
          topFastestFifties: initialLb.topFastestFifties || [],
          topFastestHundreds: initialLb.topFastestHundreds || [],
          topBestBowling: initialLb.topBestBowling || [],
        }
      : { topBatsmen: [], topBowlers: [], topFielders: [], topFastestFifties: [], topFastestHundreds: [], topBestBowling: [], topMvps: [] }
  );

  const [rankingFormat, setRankingFormat] = useState<'T20' | 'ODI' | 'Test'>('T20');
  const [rankingCategory, setRankingCategory] = useState<'batters' | 'bowlers' | 'all-rounders'>('batters');
  const [rankingScope] = useState<'career' | 'tournament'>('career');
  const [rankingWindow, setRankingWindow] = useState<'recent' | 'all'>('recent');
  const [rankings, setRankings] = useState<{ topBatters: any[]; topBowlers: any[]; topAllRounders: any[] }>(
    initialRank || { topBatters: [], topBowlers: [], topAllRounders: [] }
  );

  const [battingSort, setBattingSort] = useState('Runs');
  const [bowlingSort, setBowlingSort] = useState('Wickets');
  const [fieldingSort, setFieldingSort] = useState('Catches');
  const [refreshing, setRefreshing] = useState(false);

  const requestSeqRef = useRef(0);
  const rankingsSeqRef = useRef(0);

  const handleTabChange = useCallback((tab: 'batting' | 'bowling' | 'fielding') => {
    setActiveTab(tab);
    scrollY.setValue(0);
    flatListRef.current?.scrollToOffset?.({ offset: 0, animated: false });
  }, [scrollY]);

  const handleDivisionChange = useCallback((div: 'all' | 'international' | 'ipl') => {
    setSelectedDivision(div);
    scrollY.setValue(0);
    flatListRef.current?.scrollToOffset?.({ offset: 0, animated: false });
  }, [scrollY]);

  const handleFormatChange = useCallback((fmt: 'all' | 'T20' | 'ODI') => {
    setSelectedFormat(fmt);
    if (fmt === 'T20' || fmt === 'ODI') {
      setRankingFormat(fmt);
    }
    scrollY.setValue(0);
    flatListRef.current?.scrollToOffset?.({ offset: 0, animated: false });
  }, [scrollY]);

  const fetchRankingsData = useCallback(async (fmt: string, scp: string, win: string) => {
    const seq = ++rankingsSeqRef.current;
    const rkKey = `rankings_${fmt}_${scp}_${win}_10`;
    let cached = clientCache.get<any>(rkKey, true);
    if (!cached) {
      cached = await clientCache.getAsync<any>(rkKey, true);
    }
    if (seq !== rankingsSeqRef.current) return;
    if (cached) {
      setRankings(cached);
    }
    try {
      const res = await api.get(`/players/rankings?format=${fmt}&scope=${scp}&window=${win}&limit=10`);
      if (seq !== rankingsSeqRef.current) return;
      if (res?.data?.success) {
        setRankings(res.data.data);
        clientCache.set(rkKey, res.data.data);
      }
    } catch (err) {
      if (seq === rankingsSeqRef.current) {
        console.error('Error fetching rankings:', err);
      }
    }
  }, []);

  const fetchAllStats = useCallback(async (
    division: 'all' | 'international' | 'ipl',
    format: 'all' | 'T20' | 'ODI',
    fmt: string,
    scp: string,
    win: string,
    forceNetwork = false
  ) => {
    const seq = ++requestSeqRef.current;
    const lKey = `leaderboard_${division}_${format}`;
    const rkKey = `rankings_${fmt}_${scp}_${win}_10`;

    let cachedLb = forceNetwork ? null : clientCache.get<any>(lKey, true);
    let cachedRank = forceNetwork ? null : clientCache.get<any>(rkKey, true);

    if (cachedLb) setLeaderboard(cachedLb);
    if (cachedRank) setRankings(cachedRank);

    if (!forceNetwork && (!cachedLb || !cachedRank)) {
      const [diskLb, diskRank] = await Promise.all([
        cachedLb ? Promise.resolve(cachedLb) : clientCache.getAsync<any>(lKey, true),
        cachedRank ? Promise.resolve(cachedRank) : clientCache.getAsync<any>(rkKey, true),
      ]);
      if (seq !== requestSeqRef.current) return;

      if (diskLb) {
        cachedLb = diskLb;
        setLeaderboard(diskLb);
      }
      if (diskRank) {
        cachedRank = diskRank;
        setRankings(diskRank);
      }
    }

    if (!cachedLb && !forceNetwork) {
      setIsLoading(true);
    } else {
      setIsLoading(false);
    }
    setErrorMsg(null);

    try {
      const [lbRes, rankRes] = await Promise.allSettled([
        api.get(`/players/leaderboard?division=${division}&format=${format}`),
        api.get(`/players/rankings?format=${fmt}&scope=${scp}&window=${win}&limit=10`),
      ]);
      if (seq !== requestSeqRef.current) return;

      if (lbRes.status === 'fulfilled' && lbRes.value?.data?.success) {
        setLeaderboard(lbRes.value.data.data);
        clientCache.set(lKey, lbRes.value.data.data);
      } else if (lbRes.status === 'rejected' && !cachedLb) {
        setErrorMsg(lbRes.reason?.response?.data?.message || 'Unable to load leaderboard stats.');
      }

      if (rankRes.status === 'fulfilled' && rankRes.value?.data?.success) {
        setRankings(rankRes.value.data.data);
        clientCache.set(rkKey, rankRes.value.data.data);
      }
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return;
      if (!cachedLb) {
        setErrorMsg(err?.response?.data?.message || 'Unable to load stats.');
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchAllStats(selectedDivision, selectedFormat, rankingFormat, rankingScope, rankingWindow, false);
    }, [fetchAllStats, rankingFormat, rankingScope, rankingWindow, selectedDivision, selectedFormat])
  );

  const handleManualRefresh = useCallback(async () => {
    setRefreshing(true);
    await clientCache.invalidateStatsCaches();
    await fetchAllStats(selectedDivision, selectedFormat, rankingFormat, rankingScope, rankingWindow, true);
  }, [fetchAllStats, rankingFormat, rankingScope, rankingWindow, selectedDivision, selectedFormat]);

  const resolveDisplayTeam = useCallback((player: any, rawTeam: any, division: string) => {
    const pName = (player?.name || '').toLowerCase();
    const isIndian = [
      'sharma', 'yadav', 'samson', 'gill', 'gaikwad', 'pandya',
      'bumrah', 'siraj', 'patel', 'arshdeep', 'kohli', 'rahul',
      'pant', 'chahal', 'dube', 'iyer', 'jaiswal', 'singh', 'rinku',
    ].some((sub) => pName.includes(sub));

    if (division === 'ipl') {
      return rawTeam;
    }

    if (isIndian) {
      return {
        name: 'India',
        shortName: 'IND',
        flag: '🇮🇳',
        color: '#0078FF',
        teamId: 'INT_IND',
      };
    }

    const isSouthAfrican = [
      'ferreira', 'naicker', 'marco', 'kg', 'khoza', 'klaasen',
      'de kock', 'rabada', 'miller', 'bavuma', 'nortje', 'stubbs',
    ].some((sub) => pName.includes(sub));

    if (isSouthAfrican) {
      return {
        name: 'South Africa',
        shortName: 'SA',
        flag: '🇿🇦',
        color: '#007A3D',
        teamId: 'INT_RSA',
      };
    }

    return rawTeam;
  }, []);

  const handlePlayerPress = useCallback((item: any) => {
    const pId = extractPlayerRouteId(item);
    if (pId) {
      router.push({ pathname: '/player-career', params: { id: pId } });
    }
  }, [router]);

  const renderBattingItem = useCallback(({ item, index }: { item: any; index: number }) => {
    const isFastestInnings = battingSort === 'Fastest 50' || battingSort === 'Fastest 100';
    const player = item.playerId || { name: item.playerName || 'Unknown Player' };
    const stats = item.batting || {};
    const runs = stats.runs || 0;
    const balls = stats.balls || 0;
    const team = resolveDisplayTeam(player, item.team, selectedDivision);
    const strikeRate = calcStrikeRate(runs, balls);
    const inningsCount = stats.innings !== undefined ? stats.innings : (stats.matches || 1);
    const average = calcBattingAvg(runs, inningsCount, stats.notOuts || 0);
    const displayName = getDisplayPlayerName(player);

    const opponent = item.opponent ? resolveDisplayTeam(null, item.opponent, selectedDivision) : null;
    const formattedDate = item.date ? formatMatchDate(item.date, '') : '';
    const rankColor = index === 0 ? '#F59E0B' : index === 1 ? '#94A3B8' : index === 2 ? '#D97706' : colors.primary;

    return (
      <TouchableOpacity activeOpacity={0.7} onPress={() => handlePlayerPress(item)}>
        <Card style={styles.card}>
          <View style={styles.row}>
            <Text style={[styles.rank, { color: rankColor }]}>#{index + 1}</Text>
            <Avatar name={displayName} size={38} style={styles.avatar} />
            <View style={styles.info}>
              <View style={styles.nameAndTeamRow}>
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
                  {displayName}
                </Text>
                {team ? (
                  <View style={[styles.teamBadge, { backgroundColor: colors.surfaceLighter || 'rgba(255,255,255,0.06)', borderColor: colors.border }]}>
                    <TeamLogo
                      shortName={team.shortName}
                      teamName={team.name}
                      teamId={team.teamId}
                      playerName={selectedDivision === 'ipl' ? undefined : displayName}
                      country={selectedDivision === 'ipl' ? undefined : player.country}
                      logoUrl={team.logo}
                      fallbackEmoji={team.flag}
                      size={14}
                    />
                    <Text style={[styles.teamBadgeText, { color: team.color || colors.text }]}>
                      {team.shortName || team.name}
                    </Text>
                  </View>
                ) : null}
              </View>

              {isFastestInnings ? (
                <>
                  <Text style={[styles.subText, { color: colors.textMuted }]} numberOfLines={1}>
                    Score: <Text style={{ color: colors.text, fontWeight: '700' }}>{runs} ({balls}b)</Text> • {stats.fours || 0}x4, {stats.sixes || 0}x6 • SR {strikeRate}
                  </Text>
                  <Text style={[styles.matchDateText, { color: colors.textMuted }]} numberOfLines={1}>
                    {opponent ? `vs ${opponent.shortName || opponent.name} • ` : ''}
                    {formattedDate || 'Match Knock'}
                  </Text>
                </>
              ) : (
                <>
                  <Text style={[styles.subText, { color: colors.textMuted }]}>
                    Inn: <Text style={{ color: colors.text, fontWeight: '700' }}>{stats.innings ?? stats.matches ?? 0}</Text> | Runs: <Text style={{ color: colors.text, fontWeight: '700' }}>{runs}</Text> | HS: <Text style={{ color: colors.primary, fontWeight: '700' }}>{stats.highestScore || 0}</Text> | SR: {strikeRate}
                  </Text>
                  <Text style={[styles.matchDateText, { color: colors.textMuted }]}>
                    Avg: {average} | 100s: {stats.hundreds || 0} | 50s: {stats.fifties || 0}
                    {stats.fastestFifty ? ` | F50: ${stats.fastestFifty}b` : ''}
                    {stats.fastestHundred ? ` | F100: ${stats.fastestHundred}b` : ''}
                  </Text>
                </>
              )}
            </View>
            <View style={styles.statsRight}>
              <Text style={[styles.mainStat, (battingSort === 'MVPs' || battingSort === 'Fastest 50' || battingSort === 'Fastest 100') ? { color: '#F59E0B' } : { color: colors.text }]}>
                {battingSort === 'Innings' ? (stats.innings ?? stats.matches ?? 0) :
                 battingSort === 'Average' ? average :
                 battingSort === 'Strike Rate' ? strikeRate :
                 battingSort === 'Highest Score' ? (stats.highestScore || 0) :
                 battingSort === 'Sixes' ? (stats.sixes || 0) :
                 battingSort === 'Fours' ? (stats.fours || 0) :
                 battingSort === '50s' ? (stats.fifties || 0) :
                 battingSort === '100s' ? (stats.hundreds || 0) :
                 battingSort === 'Fastest 50' ? (stats.fastestFifty ? `${stats.fastestFifty}b` : '—') :
                 battingSort === 'Fastest 100' ? (stats.fastestHundred ? `${stats.fastestHundred}b` : '—') :
                 battingSort === 'MVPs' ? (item.mvps || 0) :
                 runs}
              </Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                {battingSort === 'Innings' ? 'Innings' :
                 battingSort === 'Highest Score' ? 'High Score' :
                 battingSort === 'Runs' ? 'Runs' :
                 battingSort === 'Fastest 50' ? 'Balls' :
                 battingSort === 'Fastest 100' ? 'Balls' :
                 battingSort === 'Strike Rate' ? 'SR' :
                 battingSort === 'Average' ? 'Avg' :
                 battingSort === 'MVPs' ? 'MVPs' : battingSort}
              </Text>
            </View>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </View>
        </Card>
      </TouchableOpacity>
    );
  }, [battingSort, colors, handlePlayerPress, resolveDisplayTeam, selectedDivision]);

  const renderBowlingItem = useCallback(({ item, index }: { item: any; index: number }) => {
    const player = item.playerId || { name: item.playerName || 'Unknown Player' };
    const stats = item.bowling || {};
    const wickets = stats.wickets || 0;
    const runsConceded = stats.runsConceded || 0;
    const overs = stats.overs || 0;
    const team = resolveDisplayTeam(player, item.team, selectedDivision);
    const economy = calcEconomy(runsConceded, overs);
    const average = wickets > 0 ? (runsConceded / wickets).toFixed(1) : '0.0';
    const displayName = getDisplayPlayerName(player);
    const rankColor = index === 0 ? '#F59E0B' : index === 1 ? '#94A3B8' : index === 2 ? '#D97706' : colors.primary;
    const isMatchSpell = item.isMatchSpell || (bowlingSort === 'Best Bowling' && (item.opponent || item.date));
    const opponent = item.opponent;
    const formattedDate = item.date ? formatMatchDate(item.date, '') : '';
    const bestBowlingStr = stats.bestBowling ? `${stats.bestBowling.wickets || 0}/${stats.bestBowling.runs || 0}` : `${wickets}/${runsConceded}`;

    return (
      <TouchableOpacity activeOpacity={0.7} onPress={() => handlePlayerPress(item)}>
        <Card style={styles.card}>
          <View style={styles.row}>
            <Text style={[styles.rank, { color: rankColor }]}>#{index + 1}</Text>
            <Avatar name={displayName} size={38} style={styles.avatar} />
            <View style={styles.info}>
              <View style={styles.nameAndTeamRow}>
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
                  {displayName}
                </Text>
                {team ? (
                  <View style={[styles.teamBadge, { backgroundColor: colors.surfaceLighter || 'rgba(255,255,255,0.06)', borderColor: colors.border }]}>
                    <TeamLogo
                      shortName={team.shortName}
                      teamName={team.name}
                      teamId={team.teamId}
                      playerName={selectedDivision === 'ipl' ? undefined : displayName}
                      country={selectedDivision === 'ipl' ? undefined : player.country}
                      logoUrl={team.logo}
                      fallbackEmoji={team.flag}
                      size={14}
                    />
                    <Text style={[styles.teamBadgeText, { color: team.color || colors.text }]}>
                      {team.shortName || team.name}
                    </Text>
                  </View>
                ) : null}
              </View>

              {isMatchSpell ? (
                <>
                  <Text style={[styles.subText, { color: colors.textMuted }]} numberOfLines={1}>
                    Spell: <Text style={{ color: colors.text, fontWeight: '700' }}>{wickets}/{runsConceded}</Text> ({overs} ov) • Econ {economy}{(stats.maidens || 0) > 0 ? ` • ${stats.maidens}M` : ''}
                  </Text>
                  <Text style={[styles.matchDateText, { color: colors.textMuted }]} numberOfLines={1}>
                    {opponent ? `vs ${opponent.shortName || opponent.name} • ` : ''}
                    {formattedDate || 'Match Spell'}
                  </Text>
                </>
              ) : (
                <>
                  <Text style={[styles.subText, { color: colors.textMuted }]}>
                    Inn: <Text style={{ color: colors.text, fontWeight: '700' }}>{stats.innings ?? 0}</Text> | BBI: <Text style={{ color: colors.primary, fontWeight: '700' }}>{bestBowlingStr}</Text> | Econ: <Text style={{ color: colors.text, fontWeight: '700' }}>{economy}</Text>
                  </Text>
                  <Text style={[styles.matchDateText, { color: colors.textMuted }]}>
                    Avg: {average} | Overs: {overs} | Runs: {runsConceded}
                    {((stats.fiveWickets || 0) > 0 || (stats.hattricks || 0) > 0) ? (
                      ` | ${stats.fiveWickets || 0}x5W${(stats.hattricks || 0) > 0 ? `, ${stats.hattricks}x🎩` : ''}`
                    ) : ''}
                  </Text>
                </>
              )}
            </View>
            <View style={styles.statsRight}>
              <Text style={[styles.mainStat, (bowlingSort === 'MVPs' || bowlingSort === '5W Haul' || bowlingSort === 'Hat-tricks' || bowlingSort === 'Best Bowling') ? { color: '#F59E0B' } : { color: colors.text }]}>
                {bowlingSort === 'Best Bowling' ? (isMatchSpell ? `${wickets}/${runsConceded}` : bestBowlingStr) :
                 bowlingSort === 'Innings' ? (stats.innings ?? 0) :
                 bowlingSort === 'Economy' ? economy :
                 bowlingSort === 'Average' ? average :
                 bowlingSort === '5W Haul' ? (stats.fiveWickets || 0) :
                 bowlingSort === 'Hat-tricks' ? (stats.hattricks || 0) :
                 bowlingSort === 'Maidens' ? (stats.maidens || 0) :
                 bowlingSort === 'MVPs' ? (item.mvps || 0) :
                 wickets}
              </Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                {bowlingSort === 'Best Bowling' ? 'Figures' :
                 bowlingSort === 'Innings' ? 'Innings' :
                 bowlingSort === 'MVPs' ? 'MVPs' :
                 bowlingSort === 'Wickets' ? 'Wickets' :
                 bowlingSort === 'Economy' ? 'Econ' :
                 bowlingSort === 'Average' ? 'Avg' :
                 bowlingSort === '5W Haul' ? '5W Hauls' :
                 bowlingSort === 'Hat-tricks' ? 'Hat-tricks' :
                 bowlingSort === 'Maidens' ? 'Maidens' : bowlingSort}
              </Text>
            </View>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </View>
        </Card>
      </TouchableOpacity>
    );
  }, [bowlingSort, colors, handlePlayerPress, resolveDisplayTeam, selectedDivision]);

  const renderFieldingItem = useCallback(({ item, index }: { item: any; index: number }) => {
    const player = item.playerId || {};
    const stats = item.fielding || {};
    const displayName = getDisplayPlayerName(player);
    const team = item.team ? resolveDisplayTeam(player, item.team, selectedDivision) : null;
    const catches = stats.catches || 0;
    const runOuts = stats.runOuts || 0;
    const stumpings = stats.stumpings || 0;
    const totalDismissals = catches + runOuts + stumpings;
    const rankColor = index === 0 ? '#F59E0B' : index === 1 ? '#94A3B8' : index === 2 ? '#D97706' : '#10B981';

    return (
      <TouchableOpacity activeOpacity={0.7} onPress={() => handlePlayerPress(item)}>
        <Card style={styles.card}>
          <View style={styles.row}>
            <Text style={[styles.rank, { color: rankColor }]}>#{index + 1}</Text>
            <Avatar name={displayName} size={38} style={styles.avatar} />
            <View style={styles.info}>
              <View style={styles.nameAndTeamRow}>
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
                  {displayName}
                </Text>
                {team ? (
                  <View style={[styles.teamBadge, { backgroundColor: colors.surfaceLighter || 'rgba(255,255,255,0.06)', borderColor: colors.border }]}>
                    <TeamLogo
                      shortName={team.shortName}
                      teamName={team.name}
                      teamId={team.teamId}
                      playerName={selectedDivision === 'ipl' ? undefined : displayName}
                      country={selectedDivision === 'ipl' ? undefined : player.country}
                      logoUrl={team.logo}
                      fallbackEmoji={team.flag}
                      size={14}
                    />
                    <Text style={[styles.teamBadgeText, { color: team.color || colors.text }]}>
                      {team.shortName || team.name}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.subText, { color: colors.textMuted }]}>
                Catches: <Text style={{ color: colors.text, fontWeight: '700' }}>{catches}</Text> | Run Outs: {runOuts}
              </Text>
              <Text style={[styles.matchDateText, { color: colors.textMuted }]}>
                Stumpings: {stumpings} | Matches: {item.matches || 0}
              </Text>
            </View>
            <View style={styles.statsRight}>
              <Text style={[styles.mainStat, { color: '#10B981' }]}>
                {fieldingSort === 'Catches' ? catches :
                 fieldingSort === 'Run Outs' ? runOuts :
                 fieldingSort === 'Stumpings' ? stumpings :
                 totalDismissals}
              </Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                {fieldingSort === 'Total Dismissals' ? 'Dismissals' : fieldingSort}
              </Text>
            </View>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </View>
        </Card>
      </TouchableOpacity>
    );
  }, [colors, fieldingSort, handlePlayerPress, resolveDisplayTeam, selectedDivision]);

  const rankingsListData = useMemo(() => {
    if (rankingCategory === 'all-rounders') {
      return rankings.topAllRounders || [];
    }
    if (rankingCategory === 'bowlers' || (activeTab === 'bowling' && rankingCategory !== 'batters')) {
      return rankings.topBowlers || [];
    }
    return rankings.topBatters || [];
  }, [activeTab, rankingCategory, rankings]);

  const renderRankingCard = useCallback(({ item, index }: { item: any; index: number }) => {
    const isGold = index === 0;
    const isSilver = index === 1;
    const isBronze = index === 2;

    const rankBadgeColor = isGold ? '#F59E0B' : isSilver ? '#94A3B8' : isBronze ? '#D97706' : colors.primary;
    const rankLabel = isGold ? '👑 #1' : isSilver ? '🥈 #2' : isBronze ? '🥉 #3' : `#${index + 1}`;
    const displayName = getDisplayPlayerName({ name: item.playerName });

    return (
      <TouchableOpacity activeOpacity={0.7} onPress={() => handlePlayerPress(item)}>
        <Card
          style={[
            styles.card,
            isGold && {
              borderColor: 'rgba(245, 158, 11, 0.45)',
              borderWidth: 1.5,
              backgroundColor: isDarkMode ? '#171923' : '#FFFDF5',
            },
          ]}
        >
          <View style={styles.row}>
            <View style={{ alignItems: 'center', minWidth: 46, marginRight: 6 }}>
              <Text style={{ fontSize: 13, fontWeight: '900', color: rankBadgeColor }}>
                {rankLabel}
              </Text>
              {item.trend && (
                <View
                  style={{
                    marginTop: 3,
                    paddingHorizontal: 5,
                    paddingVertical: 1.5,
                    borderRadius: 4,
                    backgroundColor: item.trend.isNew
                      ? 'rgba(6, 182, 212, 0.12)'
                      : item.trend.change > 0
                      ? 'rgba(16, 185, 129, 0.14)'
                      : item.trend.change < 0
                      ? 'rgba(239, 68, 68, 0.14)'
                      : 'rgba(148, 163, 184, 0.12)',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 9,
                      fontWeight: '800',
                      color: item.trend.isNew
                        ? '#06B6D4'
                        : item.trend.change > 0
                        ? '#10B981'
                        : item.trend.change < 0
                        ? '#EF4444'
                        : '#94A3B8',
                    }}
                  >
                    {item.trend.isNew
                      ? 'NEW'
                      : item.trend.change > 0
                      ? `▲ +${item.trend.change}`
                      : item.trend.change < 0
                      ? `▼ ${Math.abs(item.trend.change)}`
                      : '▬ 0'}
                  </Text>
                </View>
              )}
            </View>

            <Avatar name={displayName} size={42} style={styles.avatar} />

            <View style={styles.info}>
              <View style={styles.nameAndTeamRow}>
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                  {displayName}
                </Text>
              </View>

              {rankingCategory === 'batters' && item.stats && (
                <>
                  <Text style={[styles.subText, { color: colors.textMuted }]}>
                    Runs/M: <Text style={{ color: colors.text, fontWeight: '700' }}>{item.stats.runsPerMatch}</Text> | Avg: <Text style={{ color: colors.primary, fontWeight: '700' }}>{item.stats.average}</Text> | SR: {item.stats.strikeRate}
                  </Text>
                  <Text style={[styles.subText, { color: colors.textMuted, fontSize: 10, marginTop: 2 }]}>
                    Runs: {item.stats.runs} | Inngs: {item.stats.innings} | Cons: {item.components?.consistencyScore || 50}%
                  </Text>
                </>
              )}

              {rankingCategory === 'bowlers' && item.stats && (
                <>
                  <Text style={[styles.subText, { color: colors.textMuted }]}>
                    W/M: <Text style={{ color: colors.text, fontWeight: '700' }}>{item.stats.wicketsPerMatch}</Text> | Econ: <Text style={{ color: colors.primary, fontWeight: '700' }}>{item.stats.economy}</Text> | Avg: {item.stats.average}
                  </Text>
                  <Text style={[styles.subText, { color: colors.textMuted, fontSize: 10, marginTop: 2 }]}>
                    Overs: {item.stats.overs} ({item.stats.legalBalls}b) | Wickets: {item.stats.wickets}
                  </Text>
                </>
              )}

              {rankingCategory === 'all-rounders' && item.stats && (
                <>
                  <Text style={[styles.subText, { color: colors.textMuted }]}>
                    Bat: <Text style={{ color: '#10B981', fontWeight: '700' }}>{item.battingRating || 'N/A'}</Text> | Bowl: <Text style={{ color: '#3B82F6', fontWeight: '700' }}>{item.bowlingRating || 'N/A'}</Text>
                  </Text>
                  <Text style={[styles.subText, { color: colors.textMuted, fontSize: 10, marginTop: 2 }]}>
                    Runs: {item.stats.runs} ({item.stats.ballsFaced}b) | Wkts: {item.stats.wickets} ({item.stats.oversBowled} ov)
                  </Text>
                </>
              )}
            </View>

            <View style={[styles.statsRight, { minWidth: 62, alignItems: 'flex-end' }]}>
              <View
                style={{
                  backgroundColor: isGold ? 'rgba(245, 158, 11, 0.15)' : 'rgba(59, 130, 246, 0.12)',
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: isGold ? 'rgba(245, 158, 11, 0.4)' : 'rgba(59, 130, 246, 0.25)',
                }}
              >
                <Text style={{ fontSize: 15, fontWeight: '900', color: isGold ? '#F59E0B' : colors.primary }}>
                  {item.rating || item.rawRating || 0}
                </Text>
              </View>
              <Text style={{ fontSize: 9, fontWeight: '800', color: colors.textMuted, marginTop: 2, letterSpacing: 0.5 }}>
                RATING
              </Text>
              <Text style={{ fontSize: 8, fontWeight: '800', color: rankingWindow === 'recent' ? '#10B981' : '#8B5CF6', marginTop: 1, letterSpacing: 0.3 }}>
                {rankingWindow === 'recent' ? 'FORM (20M)' : 'CAREER'}
              </Text>
            </View>

            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </View>
        </Card>
      </TouchableOpacity>
    );
  }, [colors, handlePlayerPress, isDarkMode, rankingCategory, rankingWindow]);

  const sortedLeaderboardData = useMemo(() => {
    if (activeTab === 'batting') {
      if (battingSort === 'Fastest 50') {
        return (leaderboard.topFastestFifties || []).slice(0, 15);
      }
      if (battingSort === 'Fastest 100') {
        return (leaderboard.topFastestHundreds || []).slice(0, 15);
      }
      const data = [...(leaderboard.topBatsmen || [])];
      return data.sort((a, b) => {
        const statsA = a.batting || {};
        const statsB = b.batting || {};
        const runsA = statsA.runs || 0;
        const runsB = statsB.runs || 0;
        const ballsA = statsA.balls || 0;
        const ballsB = statsB.balls || 0;
        const srA = ballsA > 0 ? (runsA / ballsA) * 100 : 0;
        const srB = ballsB > 0 ? (runsB / ballsB) * 100 : 0;
        const inngsA = statsA.innings !== undefined ? statsA.innings : (statsA.matches || 1);
        const outsA = Math.max(0, inngsA - (statsA.notOuts || 0));
        const avgA = outsA > 0 ? runsA / outsA : runsA;
        const inngsB = statsB.innings !== undefined ? statsB.innings : (statsB.matches || 1);
        const outsB = Math.max(0, inngsB - (statsB.notOuts || 0));
        const avgB = outsB > 0 ? runsB / outsB : runsB;

        switch (battingSort) {
          case 'Runs': return runsB - runsA;
          case 'Innings': return ((statsB.innings ?? statsB.matches ?? 0) - (statsA.innings ?? statsA.matches ?? 0)) || (runsB - runsA);
          case 'Average': return avgB - avgA;
          case 'Strike Rate': return srB - srA;
          case 'Highest Score': return (statsB.highestScore || 0) - (statsA.highestScore || 0);
          case 'Sixes': return (statsB.sixes || 0) - (statsA.sixes || 0);
          case 'Fours': return (statsB.fours || 0) - (statsA.fours || 0);
          case '50s': return (statsB.fifties || 0) - (statsA.fifties || 0);
          case '100s': return (statsB.hundreds || 0) - (statsA.hundreds || 0);
          case 'Fastest 50': {
            const valA = statsA.fastestFifty && statsA.fastestFifty > 0 ? statsA.fastestFifty : 999999;
            const valB = statsB.fastestFifty && statsB.fastestFifty > 0 ? statsB.fastestFifty : 999999;
            if (valA !== valB) return valA - valB;
            return (statsB.fifties || 0) - (statsA.fifties || 0);
          }
          case 'Fastest 100': {
            const valA = statsA.fastestHundred && statsA.fastestHundred > 0 ? statsA.fastestHundred : 999999;
            const valB = statsB.fastestHundred && statsB.fastestHundred > 0 ? statsB.fastestHundred : 999999;
            if (valA !== valB) return valA - valB;
            return (statsB.hundreds || 0) - (statsA.hundreds || 0);
          }
          case 'MVPs': return (b.mvps || 0) - (a.mvps || 0) || (runsB - runsA);
          default: return runsB - runsA;
        }
      });
    } else if (activeTab === 'bowling') {
      if (bowlingSort === 'Best Bowling' && leaderboard.topBestBowling && leaderboard.topBestBowling.length > 0) {
        return leaderboard.topBestBowling.slice(0, 10);
      }
      const data = [...(leaderboard.topBowlers || [])];
      return data.sort((a, b) => {
        const statsA = a.bowling || {};
        const statsB = b.bowling || {};
        const wktsA = statsA.wickets || 0;
        const wktsB = statsB.wickets || 0;
        const rcA = statsA.runsConceded || 0;
        const rcB = statsB.runsConceded || 0;
        const ballsA = toBalls(statsA.overs);
        const ballsB = toBalls(statsB.overs);
        const econA = ballsA > 0 ? (rcA / ballsA) * 6 : 999;
        const econB = ballsB > 0 ? (rcB / ballsB) * 6 : 999;
        const avgA = wktsA > 0 ? rcA / wktsA : 999;
        const avgB = wktsB > 0 ? rcB / wktsB : 999;

        switch (bowlingSort) {
          case 'Wickets': return wktsB - wktsA;
          case 'Best Bowling': {
            const bBestW = statsB.bestBowling?.wickets || 0;
            const aBestW = statsA.bestBowling?.wickets || 0;
            const bBestR = statsB.bestBowling?.runs ?? 999;
            const aBestR = statsA.bestBowling?.runs ?? 999;
            if (bBestW !== aBestW) return bBestW - aBestW;
            return aBestR - bBestR;
          }
          case 'Innings': return ((statsB.innings ?? 0) - (statsA.innings ?? 0)) || (wktsB - wktsA);
          case 'Economy': return econA - econB;
          case 'Average': return avgA - avgB;
          case '5W Haul': return (statsB.fiveWickets || 0) - (statsA.fiveWickets || 0) || (wktsB - wktsA);
          case 'Hat-tricks': return (statsB.hattricks || 0) - (statsA.hattricks || 0) || (wktsB - wktsA);
          case 'Maidens': return (statsB.maidens || 0) - (statsA.maidens || 0);
          case 'MVPs': return (b.mvps || 0) - (a.mvps || 0) || (wktsB - wktsA);
          default: return wktsB - wktsA;
        }
      });
    } else {
      const data = [...(leaderboard.topFielders || [])];
      return data.sort((a, b) => {
        const statsA = a.fielding || {};
        const statsB = b.fielding || {};
        const catA = statsA.catches || 0;
        const catB = statsB.catches || 0;
        const roA = statsA.runOuts || 0;
        const roB = statsB.runOuts || 0;
        const stA = statsA.stumpings || 0;
        const stB = statsB.stumpings || 0;
        const totA = catA + roA + stA;
        const totB = catB + roB + stB;

        switch (fieldingSort) {
          case 'Catches': return catB - catA || totB - totA;
          case 'Run Outs': return roB - roA || totB - totA;
          case 'Stumpings': return stB - stA || totB - totA;
          case 'Total Dismissals': return totB - totA || catB - catA;
          default: return catB - catA;
        }
      });
    }
  }, [activeTab, battingSort, bowlingSort, fieldingSort, leaderboard]);

  const isRankingActive =
    (activeTab === 'batting' && battingSort === '⭐ Ranking') ||
    (activeTab === 'bowling' && bowlingSort === '⭐ Ranking');

  const keyExtractor = useCallback((item: any, idx: number) => {
    const id = item.id || item._id || (typeof item.playerId === 'object' ? item.playerId?._id : item.playerId);
    return id ? `${id}-${idx}` : String(idx);
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Animated.View
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          if (h > 0 && Math.abs(h - headerHeight) > 2) {
            setHeaderHeight(h);
          }
        }}
        style={[
          styles.headerContainer,
          {
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            zIndex: 100,
            backgroundColor: colors.background,
            transform: [{ translateY: headerTranslateY }],
          },
        ]}
      >
        <View style={styles.topSectionPadding}>
          <View style={[styles.divisionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.divisionHeaderRow}>
              <Text style={[styles.divisionTitle, { color: colors.text }]}>🏆 Cricket Division</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TouchableOpacity
                  style={[styles.refreshStatsBtn, { backgroundColor: colors.surfaceLighter, borderColor: colors.border }]}
                  onPress={handleManualRefresh}
                  disabled={refreshing}
                >
                  {refreshing ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>🔄 Refresh</Text>
                  )}
                </TouchableOpacity>
                <Text style={[styles.divisionBadge, { color: colors.primary, backgroundColor: colors.primary + '18' }]}>
                  {selectedDivision === 'all' ? 'All' : selectedDivision === 'international' ? 'International' : 'IPL'}
                </Text>
              </View>
            </View>
            <View style={styles.divisionBtnRow}>
              {[
                { key: 'all', label: 'All', icon: '🌐' },
                { key: 'international', label: 'International', icon: '🇮🇳' },
                { key: 'ipl', label: 'IPL', icon: '🏏' },
              ].map((d) => (
                <TouchableOpacity
                  key={d.key}
                  style={[
                    styles.divisionBtn,
                    { backgroundColor: colors.background, borderColor: colors.border },
                    selectedDivision === d.key && { backgroundColor: colors.primary, borderColor: colors.primary },
                  ]}
                  onPress={() => handleDivisionChange(d.key as 'all' | 'international' | 'ipl')}
                >
                  <Text style={{ fontSize: 13, marginRight: 4 }}>{d.icon}</Text>
                  <Text
                    style={[
                      styles.divisionBtnText,
                      { color: selectedDivision === d.key ? '#fff' : colors.text },
                      selectedDivision === d.key && { fontWeight: '800' },
                    ]}
                  >
                    {d.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Format
                </Text>
                <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>
                  {selectedFormat === 'all' ? 'All Formats' : selectedFormat === 'T20' ? '⚡ T20 Format' : '🏏 ODI (50 Overs)'}
                </Text>
              </View>
              <View style={styles.divisionBtnRow}>
                {[
                  { key: 'all', label: 'All', icon: '🌐' },
                  { key: 'T20', label: 'T20', icon: '⚡' },
                  { key: 'ODI', label: 'ODI', icon: '🏏' },
                ].map((f) => (
                  <TouchableOpacity
                    key={f.key}
                    style={[
                      styles.divisionBtn,
                      { backgroundColor: colors.background, borderColor: colors.border },
                      selectedFormat === f.key && { backgroundColor: colors.primary, borderColor: colors.primary },
                    ]}
                    onPress={() => handleFormatChange(f.key as 'all' | 'T20' | 'ODI')}
                  >
                    <Text style={{ fontSize: 12, marginRight: 4 }}>{f.icon}</Text>
                    <Text
                      style={[
                        styles.divisionBtnText,
                        { color: selectedFormat === f.key ? '#fff' : colors.text },
                        selectedFormat === f.key && { fontWeight: '800' },
                      ]}
                    >
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>

          <View style={styles.tabSwitcher}>
            <TouchableOpacity
              style={[
                styles.tabBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
                activeTab === 'batting' && { backgroundColor: colors.primary, borderColor: colors.primary },
              ]}
              onPress={() => handleTabChange('batting')}
            >
              <Text style={[styles.tabBtnText, { color: activeTab === 'batting' ? '#fff' : colors.text, fontWeight: activeTab === 'batting' ? '800' : '600' }]}>🏏 Batters</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.tabBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
                activeTab === 'bowling' && { backgroundColor: colors.primary, borderColor: colors.primary },
              ]}
              onPress={() => handleTabChange('bowling')}
            >
              <Text style={[styles.tabBtnText, { color: activeTab === 'bowling' ? '#fff' : colors.text, fontWeight: activeTab === 'bowling' ? '800' : '600' }]}>🎯 Bowlers</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.tabBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
                activeTab === 'fielding' && { backgroundColor: '#10B981', borderColor: '#10B981' },
              ]}
              onPress={() => handleTabChange('fielding')}
            >
              <Text style={[styles.tabBtnText, { color: activeTab === 'fielding' ? '#fff' : colors.text, fontWeight: activeTab === 'fielding' ? '900' : '700' }]}>🧤 Fielders</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.filtersContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersScroll}>
            {activeTab === 'fielding' ? (
              FIELDING_FILTERS.map((filter) => (
                <TouchableOpacity
                  key={filter}
                  style={[
                    styles.filterPill,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                    fieldingSort === filter && { backgroundColor: '#10B981', borderColor: '#10B981' },
                  ]}
                  onPress={() => setFieldingSort(filter)}
                >
                  <Text
                    style={[
                      styles.filterText,
                      { color: colors.textMuted },
                      fieldingSort === filter && { color: '#fff', fontWeight: '800' },
                    ]}
                  >
                    {filter === 'Catches' ? '🧤 ' : filter === 'Run Outs' ? '⚡ ' : filter === 'Stumpings' ? '🏏 ' : '🛡️ '}
                    {filter}
                  </Text>
                </TouchableOpacity>
              ))
            ) : (
              <>
                {(activeTab === 'batting' ? BATTING_FILTERS : BOWLING_FILTERS).map((filter) => {
                  const isCurrent = (activeTab === 'batting' ? battingSort : bowlingSort) === filter;
                  const isRankFilter = filter === '⭐ Ranking';

                  return (
                    <TouchableOpacity
                      key={filter}
                      style={[
                        styles.filterPill,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                        isCurrent && {
                          backgroundColor: isRankFilter ? '#8B5CF6' : colors.primary,
                          borderColor: isRankFilter ? '#8B5CF6' : colors.primary,
                        },
                      ]}
                      onPress={() => {
                        if (activeTab === 'batting') {
                          setBattingSort(filter);
                          if (filter === '⭐ Ranking') {
                            setRankingCategory('batters');
                            fetchRankingsData(rankingFormat, rankingScope, rankingWindow);
                          }
                        } else {
                          setBowlingSort(filter);
                          if (filter === '⭐ Ranking') {
                            setRankingCategory('bowlers');
                            fetchRankingsData(rankingFormat, rankingScope, rankingWindow);
                          }
                        }
                      }}
                    >
                      <Text style={[styles.filterText, { color: colors.textMuted }, isCurrent && { color: '#fff', fontWeight: 'bold' }]}>
                        {filter}
                      </Text>
                    </TouchableOpacity>
                  );
                })}

                {isRankingActive && (
                  <>
                    <View style={{ width: 1, height: 18, backgroundColor: colors.border, alignSelf: 'center', marginHorizontal: 6 }} />

                    <TouchableOpacity
                      style={[
                        styles.filterPill,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                        rankingWindow === 'recent' && { backgroundColor: '#10B981', borderColor: '#10B981' },
                      ]}
                      onPress={() => setRankingWindow('recent')}
                    >
                      <Text style={[styles.filterText, { color: colors.textMuted }, rankingWindow === 'recent' && { color: '#fff', fontWeight: '800' }]}>
                        🔥 Recent 20 (Form)
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.filterPill,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                        rankingWindow === 'all' && { backgroundColor: '#8B5CF6', borderColor: '#8B5CF6' },
                      ]}
                      onPress={() => setRankingWindow('all')}
                    >
                      <Text style={[styles.filterText, { color: colors.textMuted }, rankingWindow === 'all' && { color: '#fff', fontWeight: '800' }]}>
                        🏛️ All-Time Career
                      </Text>
                    </TouchableOpacity>

                    <View style={{ width: 1, height: 18, backgroundColor: colors.border, alignSelf: 'center', marginHorizontal: 6 }} />

                    {(['T20', 'ODI', 'Test'] as const).map((fmt) => (
                      <TouchableOpacity
                        key={fmt}
                        style={[
                          styles.filterPill,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                          rankingFormat === fmt && { backgroundColor: '#8B5CF6', borderColor: '#8B5CF6' },
                        ]}
                        onPress={() => setRankingFormat(fmt)}
                      >
                        <Text style={[styles.filterText, { color: colors.textMuted }, rankingFormat === fmt && { color: '#fff', fontWeight: '800' }]}>
                          {fmt}
                        </Text>
                      </TouchableOpacity>
                    ))}

                    <TouchableOpacity
                      style={[
                        styles.filterPill,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                        rankingCategory === 'all-rounders' && { backgroundColor: '#10B981', borderColor: '#10B981' },
                      ]}
                      onPress={() => {
                        setRankingCategory((prev) =>
                          prev === 'all-rounders'
                            ? activeTab === 'batting'
                              ? 'batters'
                              : 'bowlers'
                            : 'all-rounders'
                        );
                      }}
                    >
                      <Text
                        style={[
                          styles.filterText,
                          { color: rankingCategory === 'all-rounders' ? '#fff' : colors.textMuted, fontWeight: rankingCategory === 'all-rounders' ? '800' : '600' },
                        ]}
                      >
                        ⚡ All-Rounders
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </Animated.View>

      <Animated.FlatList
        ref={flatListRef}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleManualRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
            progressViewOffset={headerHeight}
          />
        }
        data={isLoading ? [] : isRankingActive ? rankingsListData : sortedLeaderboardData}
        keyExtractor={keyExtractor}
        contentContainerStyle={[styles.list, { paddingTop: headerHeight + 8 }]}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews
        renderItem={
          isRankingActive
            ? renderRankingCard
            : activeTab === 'batting'
            ? renderBattingItem
            : activeTab === 'bowling'
            ? renderBowlingItem
            : renderFieldingItem
        }
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          isLoading ? (
            <ListSkeletonGroup count={6} itemHeight={82} />
          ) : errorMsg ? (
            <ErrorStateView message={errorMsg} onRetry={handleManualRefresh} />
          ) : (
            <EmptyStateView
              title={isRankingActive ? `No qualified ${rankingCategory} found` : `No ${activeTab} stats recorded`}
              subtitle={
                isRankingActive
                  ? `No qualified ${rankingCategory} found for ${rankingFormat} (${rankingScope}) rankings yet. Play more matches to qualify!`
                  : `No ${activeTab} stats recorded yet in this division.`
              }
            />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1
  },
  headerContainer: {
    marginBottom: 4,
  },
  topSectionPadding: {
    paddingHorizontal: 16,
  },
  divisionCard: {
    marginHorizontal: 0,
    marginTop: 10,
    marginBottom: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  refreshStatsBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  divisionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  divisionTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  divisionBadge: {
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    overflow: 'hidden',
  },
  divisionBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  divisionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  divisionBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  tabSwitcher: {
    flexDirection: 'row',
    marginTop: 4,
    marginBottom: 4,
    gap: 8,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
  },
  tabBtnText: {
    fontWeight: '700',
    fontSize: 13,
  },
  filtersContainer: {
    paddingVertical: 6,
    marginBottom: 4,
  },
  filtersScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 6,
  },
  filterText: {
    fontSize: 12,
  },
  loader: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 140,
    gap: 8,
  },
  card: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rank: {
    fontSize: 15,
    fontWeight: '900',
    width: 26,
    textAlign: 'center',
    marginRight: 8,
  },
  avatar: {
    marginRight: 8,
  },
  info: {
    flex: 1,
    justifyContent: 'center',
    paddingRight: 4,
  },
  nameAndTeamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  name: {
    fontSize: 14.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  teamBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    borderWidth: 1,
    gap: 3,
    flexShrink: 0,
  },
  teamBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  subText: {
    fontSize: 11.5,
    marginTop: 2,
    lineHeight: 16,
  },
  matchDateText: {
    fontSize: 10.5,
    marginTop: 2,
    lineHeight: 14,
  },
  statsRight: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 52,
    marginLeft: 6,
  },
  mainStat: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  statLabel: {
    fontSize: 9,
    textTransform: 'uppercase',
    fontWeight: '800',
    letterSpacing: 0.5,
    marginTop: 1,
  },
  chevron: {
    fontSize: 18,
    fontWeight: '600',
    marginLeft: 6,
    opacity: 0.5,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  // Records Specific Styles
  recordCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.2,
  },
  recordHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  recordTagContainer: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  recordBadgeText: {
    color: '#F59E0B',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  recordDateText: {
    fontSize: 11,
    fontWeight: '600',
  },
  recordTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.2,
    marginBottom: 10,
  },
  recordStatBox: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  recordHeroValue: {
    fontSize: 22,
    fontWeight: '900',
    color: '#F59E0B',
    letterSpacing: 0.3,
  },
  recordHeroLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  recordHolderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  recordHolderNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    marginBottom: 4,
  },
  recordHolderName: {
    fontSize: 14,
    fontWeight: '800',
  },
  recordDetailsText: {
    fontSize: 11.5,
    fontWeight: '500',
    lineHeight: 16,
  },
});
