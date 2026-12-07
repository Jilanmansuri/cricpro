import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../components/Theme';
import Card from '../components/Card';
import TeamLogo from '../components/TeamLogo';
import { ErrorStateView, ListSkeletonGroup } from '../components/StateViews';
import { formatMatchDate } from '../utils/cricketStats';
import api from '../services/api';

interface StandingsRow {
  teamId: { _id: string; name: string; shortName?: string; teamId?: string; logo?: string; logoUrl?: string };
  played: number;
  won: number;
  lost: number;
  tied: number;
  points: number;
  nrr: number;
}

interface LeaderRow {
  playerId: string;
  name: string;
  runs?: number;
  wickets?: number;
  count?: number;
  matches?: number;
}

export default function TournamentDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tournamentId = Array.isArray(id) ? id[0] : id;
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [tournamentName, setTournamentName] = useState('');
  const [tournamentDates, setTournamentDates] = useState('');
  const [standings, setStandings] = useState<StandingsRow[]>([]);
  const [matches, setMatches] = useState<any[]>([]);
  const [orangeCap, setOrangeCap] = useState<LeaderRow[]>([]);
  const [purpleCap, setPurpleCap] = useState<LeaderRow[]>([]);
  const [mvps, setMvps] = useState<LeaderRow[]>([]);

  const [activeTab, setActiveTab] = useState<'standings' | 'matches' | 'caps'>('standings');
  const requestSeqRef = useRef(0);

  const fetchTournamentData = useCallback(async () => {
    if (!tournamentId) {
      setIsLoading(false);
      setErrorMsg('No tournament ID specified.');
      return;
    }
    const seq = ++requestSeqRef.current;
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const [tourneyRes, standingsRes, leadersRes, matchesRes] = await Promise.all([
        api.get(`/tournaments/${tournamentId}`).catch(() => api.get('/tournaments')),
        api.get(`/tournaments/${tournamentId}/standings`),
        api.get(`/tournaments/${tournamentId}/leaders`),
        api.get(`/tournaments/${tournamentId}/matches`).catch(() => ({ data: { success: false, data: [] } })),
      ]);
      if (seq !== requestSeqRef.current) return;

      if (tourneyRes.data?.success) {
        const matched = Array.isArray(tourneyRes.data.data)
          ? tourneyRes.data.data.find((t: any) => t._id === tournamentId)
          : tourneyRes.data.data;
        if (matched) {
          setTournamentName(matched.name);
          if (matched.startDate && matched.endDate) {
            setTournamentDates(
              `${formatMatchDate(matched.startDate, 'TBD', { dateStyle: 'medium' })} - ${formatMatchDate(matched.endDate, 'TBD', { dateStyle: 'medium' })}`
            );
          }
        }
      }

      if (standingsRes.data?.success) {
        setStandings(standingsRes.data.data || []);
      }

      if (leadersRes.data?.success) {
        setOrangeCap(leadersRes.data.data.orangeCap || []);
        setPurpleCap(leadersRes.data.data.purpleCap || []);
        setMvps(leadersRes.data.data.mvps || []);
      }

      if (matchesRes.data?.success) {
        setMatches(matchesRes.data.data || []);
      }
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return;
      setErrorMsg(err?.response?.data?.message || 'Unable to load tournament details.');
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [tournamentId]);

  useFocusEffect(
    useCallback(() => {
      fetchTournamentData();
    }, [fetchTournamentData])
  );

  const handleRecalculateStandings = async () => {
    if (!tournamentId || isRecalculating) return;
    setIsRecalculating(true);
    try {
      const res = await api.post(`/tournaments/${tournamentId}/recalculate`);
      if (res.data?.success) {
        setStandings(res.data.data || []);
        await fetchTournamentData();
        Alert.alert('Updated', 'Tournament points table and NRR recalculated!');
      }
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || err.message || 'Failed to recalculate');
    } finally {
      setIsRecalculating(false);
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <ListSkeletonGroup count={5} itemHeight={86} />
      </View>
    );
  }

  if (errorMsg && !tournamentName) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <ErrorStateView message={errorMsg} onRetry={fetchTournamentData} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Top Bar */}
      <View style={[styles.navHeader, { borderBottomColor: colors.border }]}>
        <TouchableOpacity
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(drawer)/tournaments' as any))}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.navTitle, { color: colors.text }]} numberOfLines={1}>
          Tournament Hub
        </Text>
        <TouchableOpacity
          onPress={() =>
            router.push({
              pathname: '/(drawer)/(tabs)/upload',
              params: { tournamentId },
            } as any)
          }
          style={[styles.addMatchBtn, { backgroundColor: colors.primary }]}
        >
          <Text style={styles.addMatchBtnText}>+ Match</Text>
        </TouchableOpacity>
      </View>

      {/* Tournament title banner */}
      <Card style={styles.headerCard}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>{tournamentName || 'Tournament Details'}</Text>
            <Text style={[styles.desc, { color: colors.textMuted }]}>
              {tournamentDates ? `${tournamentDates} • ` : ''}{matches.length} Match{matches.length === 1 ? '' : 'es'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={handleRecalculateStandings}
            disabled={isRecalculating}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: colors.primary + '50',
              backgroundColor: colors.primary + '14',
            }}
          >
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>
              {isRecalculating ? 'Syncing...' : '↻ Sync Table'}
            </Text>
          </TouchableOpacity>
        </View>
      </Card>

      {/* Tabs list */}
      <View style={[styles.tabBar, { borderBottomColor: colors.border }]}>
        <TouchableOpacity
          onPress={() => setActiveTab('standings')}
          style={[styles.tabItem, activeTab === 'standings' && { borderBottomColor: colors.primary }]}
        >
          <Text style={[styles.tabLabel, { color: activeTab === 'standings' ? colors.primary : colors.textMuted }]}>
            POINTS TABLE
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setActiveTab('matches')}
          style={[styles.tabItem, activeTab === 'matches' && { borderBottomColor: colors.primary }]}
        >
          <Text style={[styles.tabLabel, { color: activeTab === 'matches' ? colors.primary : colors.textMuted }]}>
            MATCHES ({matches.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setActiveTab('caps')}
          style={[styles.tabItem, activeTab === 'caps' && { borderBottomColor: colors.primary }]}
        >
          <Text style={[styles.tabLabel, { color: activeTab === 'caps' ? colors.primary : colors.textMuted }]}>
            LEADERS
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 28 }]}>
        {activeTab === 'standings' && (
          <View style={styles.tabContent}>
            <Card style={styles.tableCard}>
              <View style={[styles.tableHeader, { borderBottomColor: colors.border }]}>
                <Text style={[styles.headerCell, { flex: 2.2, textAlign: 'left', color: colors.textMuted }]}>Team</Text>
                <Text style={[styles.headerCell, { color: colors.textMuted }]}>P</Text>
                <Text style={[styles.headerCell, { color: colors.textMuted }]}>W</Text>
                <Text style={[styles.headerCell, { color: colors.textMuted }]}>L</Text>
                <Text style={[styles.headerCell, { color: colors.textMuted }]}>T</Text>
                <Text style={[styles.headerCell, { flex: 1.35, color: colors.textMuted }]}>NRR</Text>
                <Text style={[styles.headerCell, { color: colors.textMuted }]}>PTS</Text>
              </View>

              {standings.map((item, idx) => {
                const teamId = item.teamId?._id || (typeof item.teamId === 'string' ? item.teamId : null);
                const teamName = item.teamId?.shortName || item.teamId?.name || (typeof item.teamId === 'string' ? item.teamId : 'Team');

                return (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => teamId && router.push({ pathname: '/team-profile', params: { id: teamId.toString() } })}
                    disabled={!teamId}
                  >
                    <View style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                      <Text style={[styles.teamNameText, { flex: 2.2, color: colors.text }]} numberOfLines={1}>
                        {idx + 1}. {teamName}
                      </Text>
                      <Text style={[styles.rowCell, { color: colors.text }]}>{item.played}</Text>
                      <Text style={[styles.rowCell, { color: colors.text }]}>{item.won}</Text>
                      <Text style={[styles.rowCell, { color: colors.textMuted }]}>{item.lost}</Text>
                      <Text style={[styles.rowCell, { color: colors.textMuted }]}>{item.tied}</Text>
                      <Text style={[styles.rowCell, { flex: 1.35, color: Number(item.nrr ?? 0) >= 0 ? '#10B981' : '#EF4444', fontWeight: '700' }]}>
                        {Number(item.nrr ?? 0) >= 0 ? `+${Number(item.nrr ?? 0).toFixed(3)}` : Number(item.nrr ?? 0).toFixed(3)}
                      </Text>
                      <Text style={[styles.rowCell, { color: colors.primary, fontWeight: '900' }]}>{item.points}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}

              {standings.length === 0 && (
                <View style={styles.emptyTable}>
                  <Text style={{ color: colors.textMuted, textAlign: 'center', marginBottom: 12 }}>
                    No team match records linked to this tournament yet.
                  </Text>
                  <TouchableOpacity
                    onPress={() =>
                      router.push({
                        pathname: '/(drawer)/(tabs)/upload',
                        params: { tournamentId },
                      } as any)
                    }
                    style={[styles.emptyCtaBtn, { backgroundColor: colors.primary }]}
                  >
                    <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>+ Scan / Add First Match</Text>
                  </TouchableOpacity>
                </View>
              )}
            </Card>
          </View>
        )}

        {activeTab === 'matches' && (
          <View style={styles.tabContent}>
            {matches.length === 0 ? (
              <Card style={styles.emptyTable}>
                <Text style={{ color: colors.textMuted, textAlign: 'center', marginBottom: 12 }}>
                  Is tournament me abhi koi match add nahi hua hai.
                </Text>
                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: '/(drawer)/(tabs)/upload',
                      params: { tournamentId },
                    } as any)
                  }
                  style={[styles.emptyCtaBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>+ Add / Scan Match</Text>
                </TouchableOpacity>
              </Card>
            ) : (
              matches.map((m) => (
                <TouchableOpacity
                  key={m._id}
                  onPress={() => router.push({ pathname: '/match-details', params: { id: m._id } })}
                  activeOpacity={0.8}
                >
                  <Card style={styles.matchCard}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                      <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700' }}>
                        {m.date ? new Date(m.date).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'Recent'} • {m.format || 'T20'}
                      </Text>
                      <Text style={{ color: colors.textMuted, fontSize: 11 }} numberOfLines={1}>
                        {m.venueId?.name || ''}
                      </Text>
                    </View>
                    <View style={styles.matchScoreRow}>
                      <View style={styles.matchTeamRow}>
                        <TeamLogo teamName={m.teamA?.name} shortName={m.teamA?.shortName} teamId={m.teamA?.teamId} size={22} />
                        <Text style={[styles.matchTeamName, { color: colors.text }]} numberOfLines={1}>
                          {m.teamA?.name || 'Team 1'}
                        </Text>
                      </View>
                      <Text style={[styles.matchScoreText, { color: colors.text }]}>
                        {m.teamAScore?.runs ?? 0}/{m.teamAScore?.wickets ?? 0} ({m.teamAScore?.overs ?? 0})
                      </Text>
                    </View>
                    <View style={[styles.matchScoreRow, { marginTop: 6 }]}>
                      <View style={styles.matchTeamRow}>
                        <TeamLogo teamName={m.teamB?.name} shortName={m.teamB?.shortName} teamId={m.teamB?.teamId} size={22} />
                        <Text style={[styles.matchTeamName, { color: colors.text }]} numberOfLines={1}>
                          {m.teamB?.name || 'Team 2'}
                        </Text>
                      </View>
                      <Text style={[styles.matchScoreText, { color: colors.text }]}>
                        {m.teamBScore?.runs ?? 0}/{m.teamBScore?.wickets ?? 0} ({m.teamBScore?.overs ?? 0})
                      </Text>
                    </View>
                    {m.result ? (
                      <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800', marginTop: 8 }}>
                        🏆 {m.result}
                      </Text>
                    ) : null}
                  </Card>
                </TouchableOpacity>
              ))
            )}
          </View>
        )}

        {activeTab === 'caps' && (
          <View style={styles.tabContent}>
            {/* Orange Cap Section */}
            <Text style={[styles.sectionTitle, { color: '#F97316' }]}>🧡 ORANGE CAP (MOST RUNS)</Text>
            <Card style={styles.leadersCard}>
              {orangeCap.map((row, idx) => {
                const pId = typeof row.playerId === 'object' ? (row.playerId as any)?._id : row.playerId;

                return (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => pId && router.push({ pathname: '/player-career', params: { id: pId.toString() } })}
                    disabled={!pId}
                  >
                    <View style={[styles.leaderRowItem, { borderBottomColor: colors.border }]}>
                      <View style={styles.leaderProfile}>
                        <Text style={[styles.rankText, { color: '#F97316' }]}>#{idx + 1}</Text>
                        <Text style={[styles.leaderName, { color: colors.text }]}>{row.name}</Text>
                      </View>
                      <Text style={[styles.leaderStat, { color: colors.text }]}>{row.runs} runs ({row.matches}M)</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
              {orangeCap.length === 0 && (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>No batting records compiled yet.</Text>
              )}
            </Card>

            {/* Purple Cap Section */}
            <Text style={[styles.sectionTitle, { color: '#A855F7', marginTop: 22 }]}>💜 PURPLE CAP (MOST WICKETS)</Text>
            <Card style={styles.leadersCard}>
              {purpleCap.map((row, idx) => {
                const pId = typeof row.playerId === 'object' ? (row.playerId as any)?._id : row.playerId;

                return (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => pId && router.push({ pathname: '/player-career', params: { id: pId.toString() } })}
                    disabled={!pId}
                  >
                    <View style={[styles.leaderRowItem, { borderBottomColor: colors.border }]}>
                      <View style={styles.leaderProfile}>
                        <Text style={[styles.rankText, { color: '#A855F7' }]}>#{idx + 1}</Text>
                        <Text style={[styles.leaderName, { color: colors.text }]}>{row.name}</Text>
                      </View>
                      <Text style={[styles.leaderStat, { color: colors.text }]}>{row.wickets} wkts ({row.matches}M)</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
              {purpleCap.length === 0 && (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>No bowling records compiled yet.</Text>
              )}
            </Card>

            {/* MVP Leaders Section */}
            <Text style={[styles.sectionTitle, { color: '#F59E0B', marginTop: 22 }]}>⭐ MOST VALUABLE PLAYERS (MVP AWARDS)</Text>
            <Card style={styles.leadersCard}>
              {mvps.map((row, idx) => {
                const pId = typeof row.playerId === 'object' ? (row.playerId as any)?._id : row.playerId;

                return (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => pId && router.push({ pathname: '/player-career', params: { id: pId.toString() } })}
                    disabled={!pId}
                  >
                    <View style={[styles.leaderRowItem, { borderBottomColor: colors.border }]}>
                      <View style={styles.leaderProfile}>
                        <Text style={[styles.rankText, { color: '#F59E0B' }]}>#{idx + 1}</Text>
                        <Text style={[styles.leaderName, { color: colors.text }]}>{row.name}</Text>
                      </View>
                      <Text style={[styles.leaderStat, { color: colors.text }]}>{row.count}x MVP</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
              {mvps.length === 0 && (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>No MVP awards recorded yet.</Text>
              )}
            </Card>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  navTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  addMatchBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  addMatchBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  headerCard: {
    margin: 16,
    marginBottom: 10,
    padding: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 4,
  },
  desc: {
    fontSize: 12,
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    marginHorizontal: 16,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '800',
  },
  scrollContent: {
    padding: 16,
  },
  tabContent: {
    width: '100%',
  },
  tableCard: {
    padding: 0,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
  },
  headerCell: {
    flex: 0.75,
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'right',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    alignItems: 'center',
  },
  teamNameText: {
    fontSize: 13,
    fontWeight: '700',
  },
  rowCell: {
    flex: 0.75,
    fontSize: 12,
    textAlign: 'right',
  },
  emptyTable: {
    alignItems: 'center',
    padding: 28,
  },
  emptyCtaBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  matchCard: {
    padding: 14,
    marginBottom: 10,
  },
  matchScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  matchTeamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  matchTeamName: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  matchScoreText: {
    fontSize: 14,
    fontWeight: '800',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginBottom: 10,
    marginLeft: 4,
  },
  leadersCard: {
    padding: 0,
  },
  leaderRowItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    alignItems: 'center',
  },
  leaderProfile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rankText: {
    fontSize: 14,
    fontWeight: '900',
  },
  leaderName: {
    fontSize: 14,
    fontWeight: '700',
  },
  leaderStat: {
    fontSize: 13,
    fontWeight: '800',
  },
  emptyText: {
    fontSize: 13,
    padding: 16,
    textAlign: 'center',
  },
});
