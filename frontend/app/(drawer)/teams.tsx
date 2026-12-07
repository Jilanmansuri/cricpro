import React, { memo, useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity, Alert, Modal, Platform, KeyboardAvoidingView } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../components/Theme';
import { useDrawerStore } from '../../store/drawerStore';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import Card from '../../components/Card';
import TeamLogo from '../../components/TeamLogo';
import { HamburgerIcon, BackIcon } from '../../components/Icons';
import { ErrorStateView, EmptyStateView, ListSkeletonGroup } from '../../components/StateViews';
import { TeamInfo } from '../../types/cricket';
import api from '../../services/api';
import Svg, { Path } from 'react-native-svg';

const ChevronRightIcon = ({ color }: { color: string }) => (
  <Svg width="16" height="16" viewBox="0 0 24 24" fill="none">
    <Path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" fill={color} />
  </Svg>
);

interface TeamRowProps {
  item: TeamInfo;
  colors: any;
  onOpenProfile: (id: string) => void;
  onOpenH2H: (id: string) => void;
}

const TeamRowItem = memo<TeamRowProps>(({ item, colors, onOpenProfile, onOpenH2H }) => {
  const teamId = item._id || item.teamId || '';
  const isIndia = item.name?.toLowerCase().includes('india') || item.shortName?.toLowerCase() === 'ind';
  const nrrNum = Number(item.stats?.nrr ?? 0);
  const nrrDisplay = Number.isFinite(nrrNum) ? nrrNum.toFixed(2) : '0.00';

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <TouchableOpacity
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
          activeOpacity={0.75}
          onPress={() => teamId && onOpenProfile(teamId)}
        >
          <TeamLogo
            teamName={item.name}
            shortName={item.shortName}
            teamId={item.teamId}
            logoUrl={item.logo || item.logoUrl}
            size={42}
            containerStyle={styles.avatar}
          />
          <View style={styles.info}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Text style={[styles.name, { color: colors.text }]}>{item.name}</Text>
            </View>
            <Text style={[styles.stats, { color: colors.textMuted }]}>
              Matches: {item.stats?.matches || 0} | NRR: {nrrDisplay}
            </Text>
          </View>
        </TouchableOpacity>

        {isIndia && teamId && (
          <TouchableOpacity
            onPress={() => onOpenH2H(teamId)}
            style={[styles.miniH2hBadge, { backgroundColor: colors.primary + '20', borderColor: colors.primary, marginRight: 8 }]}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          >
            <Text style={[styles.miniH2hText, { color: colors.primary }]}>H2H 📊</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => teamId && onOpenProfile(teamId)}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
        >
          <Text style={[styles.pointsText, { color: colors.primary }]}>
            {item.stats?.points || 0} pts
          </Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
});
TeamRowItem.displayName = 'TeamRowItem';

export default function TeamsDrawerScreen() {
  const { colors, isDarkMode } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const openDrawer = useDrawerStore((state) => state.openDrawer);

  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [teams, setTeams] = useState<TeamInfo[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const requestSeqRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchTeams = useCallback(async (searchQuery = '', isRefresh = false) => {
    const seq = ++requestSeqRef.current;
    if (!isRefresh) setErrorMsg(null);
    try {
      const encoded = encodeURIComponent(searchQuery);
      const res = await api.get(`/teams?search=${encoded}`);
      if (seq !== requestSeqRef.current) return;
      if (res.data?.success) {
        setTeams(Array.isArray(res.data.data) ? res.data.data : []);
      }
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return;
      setErrorMsg(err?.response?.data?.message || 'Failed to load teams.');
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setIsLoading(true);
      fetchTeams(debouncedSearch, false);
    }, [debouncedSearch, fetchTeams])
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchTeams(debouncedSearch, true);
  }, [debouncedSearch, fetchTeams]);

  const handleCreateTeam = useCallback(async () => {
    if (isSubmitting) return;
    if (!newTeamName.trim()) {
      Alert.alert('Error', 'Team name cannot be empty');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.post('/teams', { name: newTeamName.trim() });
      if (res.data?.success) {
        Alert.alert('Success', 'Team created successfully!');
        setNewTeamName('');
        setCreateModalVisible(false);
        fetchTeams(debouncedSearch, false);
      } else {
        throw new Error(res.data?.message || 'Creation failed');
      }
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || err.message || 'Failed to create team');
    } finally {
      setIsSubmitting(false);
    }
  }, [debouncedSearch, fetchTeams, isSubmitting, newTeamName]);

  const handleOpenProfile = useCallback((id: string) => {
    router.push({ pathname: '/team-profile', params: { id } });
  }, [router]);

  const handleOpenH2H = useCallback((id: string) => {
    router.push({ pathname: '/team-h2h' as any, params: { teamId: id } });
  }, [router]);

  const renderTeamRow = useCallback(({ item }: { item: TeamInfo }) => (
    <TeamRowItem
      item={item}
      colors={colors}
      onOpenProfile={handleOpenProfile}
      onOpenH2H={handleOpenH2H}
    />
  ), [colors, handleOpenH2H, handleOpenProfile]);

  const keyExtractor = useCallback((item: TeamInfo, idx: number) => item._id || item.teamId || String(idx), []);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.headerBar, { backgroundColor: colors.surface, borderBottomColor: colors.border, paddingTop: Math.max(insets.top, 12) + 6 }]}>
        <TouchableOpacity
          onPress={() => router.replace('/(drawer)/(tabs)')}
          style={styles.headerBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <BackIcon color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Teams Management</Text>
        <TouchableOpacity
          onPress={openDrawer}
          style={styles.headerBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <HamburgerIcon color={colors.text} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[
          styles.h2hCard,
          {
            backgroundColor: isDarkMode ? '#111e38' : '#EFF6FF',
            borderColor: isDarkMode ? '#1E3A8A' : '#BFDBFE',
          },
        ]}
        onPress={() => router.push('/team-h2h' as any)}
        activeOpacity={0.82}
      >
        <View style={styles.h2hLeft}>
          <View style={[styles.h2hIconBox, { backgroundColor: isDarkMode ? '#1E293B' : '#DBEAFE' }]}>
            <Text style={{ fontSize: 22 }}>🇮🇳</Text>
          </View>
          <View style={styles.h2hInfo}>
            <View style={styles.h2hTitleRow}>
              <Text style={[styles.h2hTitle, { color: colors.text }]}>India Head-to-Head Table</Text>
              <View style={[styles.h2hBadge, { backgroundColor: colors.primary }]}>
                <Text style={styles.h2hBadgeText}>POINTS TABLE</Text>
              </View>
            </View>
            <Text style={[styles.h2hSub, { color: colors.textMuted }]}>
              Played, Won, Lost & Win % vs all nations
            </Text>
          </View>
        </View>
        <View style={[styles.h2hActionPill, { backgroundColor: colors.primary }]}>
          <Text style={styles.h2hActionText}>View</Text>
          <ChevronRightIcon color="#FFFFFF" />
        </View>
      </TouchableOpacity>

      <View style={styles.topRow}>
        <View style={[styles.searchContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TextInput
            placeholder="Search teams..."
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
            style={[styles.searchInput, { color: colors.text }]}
          />
        </View>
        <TouchableOpacity
          style={[styles.createBtn, { backgroundColor: colors.primary }]}
          onPress={() => setCreateModalVisible(true)}
        >
          <Text style={styles.createBtnText}>+ New</Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <ListSkeletonGroup count={6} itemHeight={76} />
      ) : errorMsg && teams.length === 0 ? (
        <ErrorStateView message={errorMsg} onRetry={handleRefresh} />
      ) : (
        <FlatList
          data={teams}
          keyExtractor={keyExtractor}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 30 }]}
          renderItem={renderTeamRow}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          ListEmptyComponent={
            <EmptyStateView title="No teams found" subtitle="No teams created yet or matching your search." />
          }
        />
      )}

      <Modal visible={createModalVisible} transparent animationType="slide" onRequestClose={() => setCreateModalVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Card style={styles.modalCard}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Create Team</Text>

            <Input
              label="Team Name"
              placeholder="e.g. Royal Challengers"
              value={newTeamName}
              onChangeText={setNewTeamName}
            />

            <View style={styles.modalBtnRow}>
              <Button
                title="Cancel"
                onPress={() => setCreateModalVisible(false)}
                variant="secondary"
                style={styles.modalBtn}
              />
              <Button
                title="Create"
                onPress={handleCreateTeam}
                isLoading={isSubmitting}
                style={styles.modalBtn}
              />
            </View>
          </Card>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerBtn: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  h2hCard: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  h2hLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  h2hIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  h2hInfo: {
    flex: 1,
  },
  h2hTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  h2hTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  h2hBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  h2hBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  h2hSub: {
    fontSize: 11,
    marginTop: 3,
    fontWeight: '500',
  },
  h2hActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 2,
  },
  h2hActionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  miniH2hBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
    borderWidth: 1,
  },
  miniH2hText: {
    fontSize: 10,
    fontWeight: '800',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 16,
    marginBottom: 8,
  },
  searchContainer: {
    flex: 1,
    paddingHorizontal: 16,
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
  searchInput: {
    fontSize: 14,
    fontWeight: '600',
  },
  createBtn: {
    width: 76,
    height: 48,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  createBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 14,
  },
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 10,
  },
  card: {
    padding: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    marginRight: 12,
  },
  info: {
    flex: 1,
  },
  name: {
    fontSize: 15,
    fontWeight: '800',
  },
  stats: {
    fontSize: 11,
    marginTop: 4,
  },
  pointsText: {
    fontSize: 14,
    fontWeight: '900',
    marginLeft: 8,
  },
  empty: {
    alignItems: 'center',
    marginTop: 40,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 16,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  modalBtn: {
    flex: 1,
  },
});
