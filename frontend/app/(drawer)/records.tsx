import React, { memo, useState, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  RefreshControl,
  ScrollView,
  Platform,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../components/Theme';
import { useDrawerStore } from '../../store/drawerStore';
import Card from '../../components/Card';
import Avatar from '../../components/Avatar';
import TeamLogo from '../../components/TeamLogo';
import { HamburgerIcon } from '../../components/Icons';
import { ErrorStateView, EmptyStateView, ListSkeletonGroup } from '../../components/StateViews';
import { formatMatchDate } from '../../utils/cricketStats';
import { RecordItem, RecordsData } from '../../types/cricket';
import api from '../../services/api';
import { clientCache } from '../../services/cache';

interface RecordCardProps {
  item: RecordItem & { seasonTag?: string };
  colors: any;
  isDarkMode: boolean;
  onPressPlayer: (player: RecordItem['player']) => void;
}

const RecordCardItem = memo<RecordCardProps>(({ item, colors, isDarkMode, onPressPlayer }) => {
  const isPlayerRecord = !!item.player;
  const hasPlayerLink = Boolean(item.player && (item.player._id || item.player.id));
  const displayName = isPlayerRecord ? (item.player?.fullName || item.player?.name) : null;
  const formattedDate = item.date ? formatMatchDate(item.date, '') : '';

  return (
    <TouchableOpacity
      activeOpacity={hasPlayerLink ? 0.7 : 1}
      onPress={() => hasPlayerLink && onPressPlayer(item.player)}
      disabled={!hasPlayerLink}
    >
      <Card
        style={[
          styles.recordCard,
          {
            borderColor: isDarkMode ? 'rgba(245, 158, 11, 0.3)' : 'rgba(245, 158, 11, 0.45)',
            backgroundColor: isDarkMode ? '#141824' : '#FFFFFF',
          },
        ]}
      >
        <View style={styles.recordHeaderRow}>
          <View style={styles.recordTagContainer}>
            <Text style={styles.recordBadgeText}>{item.badge || '🏆 RECORD'}</Text>
          </View>
          <Text style={[styles.recordDateText, { color: colors.textMuted }]}>
            {item.seasonTag && formattedDate
              ? `${item.seasonTag} • ${formattedDate}`
              : formattedDate
              ? `📅 ${formattedDate}`
              : item.seasonTag || '⭐ All-Time Record'}
          </Text>
        </View>

        <Text style={[styles.recordTitle, { color: colors.text }]}>{item.title}</Text>

        <View
          style={[
            styles.recordStatBox,
            {
              backgroundColor: isDarkMode ? 'rgba(245, 158, 11, 0.08)' : 'rgba(245, 158, 11, 0.1)',
              borderColor: 'rgba(245, 158, 11, 0.25)',
            },
          ]}
        >
          <Text style={styles.recordHeroValue}>{item.statValue}</Text>
          <Text style={[styles.recordHeroLabel, { color: colors.textMuted }]}>{item.statLabel}</Text>
        </View>

        <View style={styles.recordHolderRow}>
          {isPlayerRecord && (
            <Avatar name={displayName || item.player?.name || 'P'} size={40} style={{ marginRight: 10 }} />
          )}

          <View style={{ flex: 1 }}>
            <View style={styles.recordHolderNameRow}>
              {isPlayerRecord && (
                <Text style={[styles.recordHolderName, { color: colors.text }]} numberOfLines={1}>
                  {displayName}
                </Text>
              )}

              {item.team ? (
                <View
                  style={[
                    styles.teamBadge,
                    {
                      backgroundColor: colors.surfaceLighter || 'rgba(255,255,255,0.06)',
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <TeamLogo
                    shortName={item.team.shortName}
                    teamName={item.team.name}
                    teamId={item.team.teamId}
                    playerName={displayName || ''}
                    logoUrl={item.team.logo}
                    fallbackEmoji={item.team.flag}
                    size={16}
                  />
                  <Text style={[styles.teamBadgeText, { color: item.team.color || colors.text }]}>
                    {item.team.shortName || item.team.name}
                  </Text>
                </View>
              ) : null}

              {item.opponent ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textMuted }}>vs</Text>
                  <View
                    style={[
                      styles.teamBadge,
                      {
                        backgroundColor: colors.surfaceLighter || 'rgba(255,255,255,0.06)',
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <TeamLogo
                      shortName={item.opponent.shortName}
                      teamName={item.opponent.name}
                      teamId={item.opponent.teamId}
                      logoUrl={item.opponent.logo}
                      fallbackEmoji={item.opponent.flag}
                      size={16}
                    />
                    <Text style={[styles.teamBadgeText, { color: item.opponent.color || colors.text }]}>
                      {item.opponent.shortName || item.opponent.name}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>

            {item.details ? (
              <Text style={[styles.recordDetailsText, { color: colors.textMuted }]} numberOfLines={2}>
                {item.details}
              </Text>
            ) : null}
          </View>

          {hasPlayerLink && (
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          )}
        </View>
      </Card>
    </TouchableOpacity>
  );
});
RecordCardItem.displayName = 'RecordCardItem';

const RECORD_CATEGORIES = [
  { key: 'all', label: 'All Records' },
  { key: 'rankings', label: '👑 No. 1 Reign' },
  { key: 'batting', label: '🏏 Batting' },
  { key: 'bowling', label: '🎯 Bowling' },
  { key: 'fielding', label: '🧤 Fielding' },
  { key: 'team', label: '🏰 Team & Match' },
] as const;

export default function CricketRecordsScreen() {
  const { colors, isDarkMode } = useTheme();
  const { openDrawer } = useDrawerStore();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [selectedDivision, setSelectedDivision] = useState<'all' | 'international' | 'ipl'>('all');
  const [recordsCategory, setRecordsCategory] = useState<'all' | 'rankings' | 'batting' | 'bowling' | 'fielding' | 'team'>('all');
  const [records, setRecords] = useState<RecordsData>({
    rankings: [],
    batting: [],
    bowling: [],
    fielding: [],
    team: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const requestSeqRef = useRef(0);

  const fetchRecords = useCallback(async (division: 'all' | 'international' | 'ipl', forceFresh = false) => {
    const seq = ++requestSeqRef.current;
    const rKey = `records_${division}`;
    const cached = forceFresh ? null : clientCache.get<RecordsData>(rKey, true);
    if (cached) {
      setRecords(cached);
      setIsLoading(false);
    } else if (!forceFresh) {
      setIsLoading(true);
    }
    setErrorMsg(null);

    try {
      const res = await api.get(`/players/records?division=${division}`);
      if (seq !== requestSeqRef.current) return;
      if (res?.data?.success) {
        setRecords(res.data.data);
        clientCache.set(rKey, res.data.data);
      }
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return;
      if (!cached) {
        setErrorMsg(err?.response?.data?.message || 'Failed to load cricket records.');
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
      fetchRecords(selectedDivision, false);
    }, [fetchRecords, selectedDivision])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchRecords(selectedDivision, true);
  }, [fetchRecords, selectedDivision]);

  const recordsData = useMemo(() => {
    if (recordsCategory === 'rankings') return records.rankings || [];
    if (recordsCategory === 'batting') return records.batting || [];
    if (recordsCategory === 'bowling') return records.bowling || [];
    if (recordsCategory === 'fielding') return records.fielding || [];
    if (recordsCategory === 'team') return records.team || [];
    return [
      ...(records.rankings || []),
      ...(records.batting || []),
      ...(records.bowling || []),
      ...(records.fielding || []),
      ...(records.team || []),
    ];
  }, [records, recordsCategory]);

  const handlePlayerPress = useCallback((player: RecordItem['player']) => {
    if (!player) return;
    const targetId = typeof player === 'object' ? (player._id || player.id) : player;
    if (targetId) {
      router.push(`/player-career?id=${targetId}` as any);
    }
  }, [router]);

  const renderRecordCard = useCallback(({ item }: { item: RecordItem }) => (
    <RecordCardItem
      item={item}
      colors={colors}
      isDarkMode={isDarkMode}
      onPressPlayer={handlePlayerPress}
    />
  ), [colors, handlePlayerPress, isDarkMode]);

  const keyExtractor = useCallback((item: RecordItem, idx: number) => (item.id ? `${item.id}-${idx}` : String(idx)), []);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.topHeader,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
            paddingTop: insets.top + (Platform.OS === 'ios' ? 8 : 12),
          },
        ]}
      >
        <View style={styles.headerTitleRow}>
          <TouchableOpacity onPress={openDrawer} style={styles.menuBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <HamburgerIcon color={colors.text} />
          </TouchableOpacity>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[styles.title, { color: colors.text }]}>📜 Cricket Records</Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>All-time Hall of Fame & Milestone Records</Text>
          </View>
        </View>

        <View style={styles.divisionRow}>
          {[
            { key: 'all', label: 'All Divisions' },
            { key: 'international', label: '🇮🇳 International' },
            { key: 'ipl', label: '🏆 IPL' },
          ].map((d) => (
            <TouchableOpacity
              key={d.key}
              style={[
                styles.divisionPill,
                { backgroundColor: colors.background, borderColor: colors.border },
                selectedDivision === d.key && { backgroundColor: '#F59E0B', borderColor: '#F59E0B' },
              ]}
              onPress={() => setSelectedDivision(d.key as 'all' | 'international' | 'ipl')}
            >
              <Text
                style={[
                  styles.divisionText,
                  { color: selectedDivision === d.key ? '#000' : colors.textMuted },
                  selectedDivision === d.key && { fontWeight: '800' },
                ]}
              >
                {d.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryScroll}>
          {RECORD_CATEGORIES.map((cat) => (
            <TouchableOpacity
              key={cat.key}
              style={[
                styles.filterPill,
                { backgroundColor: colors.background, borderColor: colors.border },
                recordsCategory === cat.key && { backgroundColor: '#F59E0B', borderColor: '#F59E0B' },
              ]}
              onPress={() => setRecordsCategory(cat.key)}
            >
              <Text
                style={[
                  styles.filterText,
                  { color: colors.textMuted },
                  recordsCategory === cat.key && { color: '#000', fontWeight: '800' },
                ]}
              >
                {cat.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {isLoading ? (
        <ListSkeletonGroup count={5} itemHeight={140} />
      ) : errorMsg && recordsData.length === 0 ? (
        <ErrorStateView message={errorMsg} onRetry={() => fetchRecords(selectedDivision, true)} />
      ) : (
        <FlatList
          data={recordsData}
          keyExtractor={keyExtractor}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 30 }]}
          renderItem={renderRecordCard}
          showsVerticalScrollIndicator={false}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={7}
          removeClippedSubviews
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#F59E0B']} tintColor="#F59E0B" />
          }
          ListEmptyComponent={
            <EmptyStateView icon="🏆" title="No records found" subtitle="No records found in this category yet." />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topHeader: {
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  menuBtn: {
    padding: 6,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  divisionRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 10,
  },
  divisionPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  divisionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  categoryScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '700',
  },
  list: {
    padding: 16,
    paddingBottom: 40,
  },
  recordCard: {
    marginBottom: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 16,
  },
  recordHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  recordTagContainer: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  recordBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#F59E0B',
    letterSpacing: 0.5,
  },
  recordDateText: {
    fontSize: 11,
    fontWeight: '600',
  },
  recordTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 12,
    lineHeight: 22,
  },
  recordStatBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  recordHeroValue: {
    fontSize: 26,
    fontWeight: '900',
    color: '#F59E0B',
    letterSpacing: -0.5,
  },
  recordHeroLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 2,
  },
  recordHolderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  recordHolderNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  recordHolderName: {
    fontSize: 14,
    fontWeight: '800',
  },
  teamBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  teamBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  recordDetailsText: {
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 16,
  },
  chevron: {
    fontSize: 20,
    fontWeight: '300',
    marginLeft: 8,
  },
  loader: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  empty: {
    paddingVertical: 50,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
