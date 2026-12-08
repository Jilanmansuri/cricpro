import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme } from '../../../components/Theme';
import { useAuthStore } from '../../../store/authStore';
import Card from '../../../components/Card';
import Avatar from '../../../components/Avatar';
import StatCard from '../../../components/StatCard';
import TeamLogo from '../../../components/TeamLogo';
import { LineChart } from '../../../components/Charts';
import { ErrorStateView, ListSkeletonGroup } from '../../../components/StateViews';
import { formatMatchDate } from '../../../utils/cricketStats';
import { MatchSummary, TournamentSummary } from '../../../types/cricket';
import api from '../../../services/api';

export default function DashboardScreen() {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const router = useRouter();

  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [tournaments, setTournaments] = useState<TournamentSummary[]>([]);
  const [stats, setStats] = useState({
    matchesCount: 0,
    teamsCount: 0,
    tournamentsCount: 0,
    playersCount: 0,
  });

  const [hasLoaded, setHasLoaded] = useState(false);
  const requestSeqRef = useRef(0);
  const hasLoadedRef = useRef(false);

  const fetchDashboardData = useCallback(async (isRefresh = false) => {
    const seq = ++requestSeqRef.current;
    if (!hasLoadedRef.current && !isRefresh) {
      setIsLoading(true);
    }
    setErrorMsg(null);
    try {
      const [matchRes, tourneyRes, playerRes, teamRes] = await Promise.all([
        api.get('/matches?limit=6'),
        api.get('/tournaments'),
        api.get('/players?limit=1'),
        api.get('/teams?limit=1'),
      ]);

      if (seq !== requestSeqRef.current) return;

      if (matchRes.data?.success) {
        setMatches(Array.isArray(matchRes.data.data) ? matchRes.data.data : []);
        setStats((prev) => ({
          ...prev,
          matchesCount: matchRes.data.pagination?.total ?? (Array.isArray(matchRes.data.data) ? matchRes.data.data.length : 0),
        }));
      }

      if (tourneyRes.data?.success) {
        const tourneyList = Array.isArray(tourneyRes.data.data) ? tourneyRes.data.data : [];
        setTournaments(tourneyList);
        setStats((prev) => ({ ...prev, tournamentsCount: tourneyList.length }));
      }

      if (playerRes.data?.success) {
        setStats((prev) => ({
          ...prev,
          playersCount: playerRes.data.pagination?.total ?? 0,
        }));
      }

      if (teamRes.data?.success) {
        setStats((prev) => ({
          ...prev,
          teamsCount: teamRes.data.pagination?.total ?? 0,
        }));
      }

      hasLoadedRef.current = true;
      setHasLoaded(true);
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return;
      if (!hasLoadedRef.current) {
        setErrorMsg(err?.response?.data?.message || 'Unable to load dashboard summary. Check your connection.');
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
      fetchDashboardData(false);
    }, [fetchDashboardData])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchDashboardData(true);
  }, [fetchDashboardData]);

  // Build real run-aggregate trend points from fetched recent matches
  const matchRunsTrend = useMemo(() => {
    return [...matches]
      .reverse()
      .filter((m) => m.date)
      .map((m) => ({
        date: m.date,
        value: (m.teamAScore?.runs ?? 0) + (m.teamBScore?.runs ?? 0),
      }));
  }, [matches]);

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ListSkeletonGroup count={4} itemHeight={92} />
      </View>
    );
  }

  if (errorMsg && !hasLoaded) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ErrorStateView message={errorMsg} onRetry={() => fetchDashboardData(false)} />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <Card style={[styles.heroCard, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
        <View style={styles.heroContent}>
          <View style={styles.heroTextBlock}>
            <Text style={[styles.eyebrow, { color: colors.primary }]}>Cricket Dashboard</Text>
            <Text style={[styles.username, { color: colors.text }]}>{user?.username || 'Player'}</Text>
            <Text style={[styles.heroSubtext, { color: colors.textMuted }]}>Stay on top of matches, tournaments, and team momentum.</Text>
          </View>
          <Avatar name={user?.username || 'P'} size={52} />
        </View>
      </Card>

      <View style={styles.statsRow}>
        <StatCard title="Matches" value={stats.matchesCount} subtext="Recorded" style={styles.statCard} />
        <StatCard title="Tournaments" value={stats.tournamentsCount} subtext="Active" style={styles.statCard} />
      </View>
      <View style={styles.statsRow}>
        <StatCard title="Teams" value={stats.teamsCount} subtext="Tracked" style={styles.statCard} />
        <StatCard title="Players" value={stats.playersCount} subtext="Registered" style={styles.statCard} />
      </View>

      <Card style={[styles.chartCard, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>CricPro AI Intelligence</Text>
          <View style={[styles.pill, { backgroundColor: colors.accent }]}>
            <Text style={[styles.pillText, { color: colors.primary }]}>4 Tools</Text>
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {[
            { title: 'AI Analyst', sub: 'Ask Cricket Q&A', route: '/(drawer)/ai-analyst', accent: colors.primary },
            { title: 'Match Predictor', sub: 'ML Win Prob', route: '/(drawer)/ai-predictor', accent: colors.secondary },
            { title: 'Fantasy XI', sub: 'Optimal Squad', route: '/(drawer)/fantasy-builder', accent: colors.gold },
            { title: 'What-If Lab', sub: 'Simulate Overs', route: '/(drawer)/what-if-simulator', accent: colors.warning },
          ].map((tool) => (
            <TouchableOpacity
              key={tool.route}
              onPress={() => router.push(tool.route as any)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 11,
                borderRadius: 12,
                backgroundColor: colors.surfaceLighter,
                borderWidth: 1,
                borderColor: tool.accent + '55',
                minWidth: 124,
              }}
            >
              <Text style={{ color: tool.accent, fontSize: 13, fontWeight: '900' }}>{tool.title}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>{tool.sub}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </Card>

      <Card style={[styles.chartCard, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Match Scoring Trend</Text>
          <View style={[styles.pill, { backgroundColor: colors.accent }]}>
            <Text style={[styles.pillText, { color: colors.primary }]}>
              {matchRunsTrend.length > 0 ? `Last ${matchRunsTrend.length}` : 'Live Data'}
            </Text>
          </View>
        </View>
        <Text style={[styles.chartHeader, { color: colors.textMuted }]}>Combined Match Runs (Recent Fixtures)</Text>
        {matchRunsTrend.length >= 2 ? (
          <LineChart data={matchRunsTrend} title="Match Runs" />
        ) : (
          <View style={styles.emptyCard}>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Record at least 2 matches to visualize scoring momentum.
            </Text>
          </View>
        )}
      </Card>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Matches</Text>
        <TouchableOpacity onPress={() => router.push('/matches' as any)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>View All</Text>
        </TouchableOpacity>
      </View>

      {matches.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.matchesList}>
          {matches.map((item) => (
            <TouchableOpacity
              key={item._id}
              activeOpacity={0.85}
              onPress={() => router.push({ pathname: '/match-details', params: { id: item._id } })}
            >
              <Card style={styles.matchCard}>
                <Text style={[styles.matchDate, { color: colors.textMuted }]}>
                  {formatMatchDate(item.date)}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: 4 }}>
                  <TeamLogo teamName={item.teamA?.name} shortName={item.teamA?.shortName} teamId={item.teamA?.teamId} size={20} />
                  <Text style={[styles.matchVs, { color: colors.text, marginVertical: 0, flex: 1 }]} numberOfLines={1}>
                    {item.teamA?.shortName || item.teamA?.name || 'TBA'} vs {item.teamB?.shortName || item.teamB?.name || 'TBA'}
                  </Text>
                  <TeamLogo teamName={item.teamB?.name} shortName={item.teamB?.shortName} teamId={item.teamB?.teamId} size={20} />
                </View>
                <Text style={[styles.matchResult, { color: colors.primary }]} numberOfLines={1}>
                  {item.result || 'Result pending'}
                </Text>
              </Card>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : (
        <Card style={styles.emptyCard}>
          <Text style={[styles.emptyText, { color: colors.textMuted }]}>No recent matches yet.</Text>
        </Card>
      )}

      <View style={[styles.sectionHeader, { marginTop: 20 }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Active Tournaments</Text>
        <TouchableOpacity onPress={() => router.push('/tournaments')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>See All</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.tourneyList}>
        {tournaments.length > 0 ? (
          tournaments.map((t) => {
            const yearLabel = t.startDate && !Number.isNaN(new Date(t.startDate).getTime())
              ? String(new Date(t.startDate).getFullYear())
              : (t.format || 'Series');
            return (
              <TouchableOpacity
                key={t._id}
                activeOpacity={0.85}
                onPress={() => router.push({ pathname: '/tournament-details', params: { id: t._id } })}
              >
                <Card style={styles.tourneyCard}>
                  <View style={styles.tourneyHeader}>
                    <Text style={[styles.tourneyName, { color: colors.text }]}>{t.name}</Text>
                    <Text style={[styles.tourneyDates, { color: colors.textMuted }]}>{yearLabel}</Text>
                  </View>
                </Card>
              </TouchableOpacity>
            );
          })
        ) : (
          <Card style={styles.emptyCard}>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>No tournaments available right now.</Text>
          </Card>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 100,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroCard: {
    marginTop: 6,
    marginBottom: 16,
    paddingVertical: 18,
    paddingHorizontal: 18,
  },
  heroContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  heroTextBlock: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  username: {
    fontSize: 22,
    fontWeight: '900',
    marginBottom: 4,
  },
  heroSubtext: {
    fontSize: 13,
    lineHeight: 19,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 10,
    marginBottom: 12,
  },
  chartCard: {
    padding: 16,
    marginBottom: 10,
  },
  chartHeader: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 10,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  matchesList: {
    gap: 12,
    paddingRight: 4,
  },
  matchCard: {
    width: 220,
    padding: 14,
    marginRight: 12,
  },
  matchDate: {
    fontSize: 11,
    marginBottom: 4,
  },
  matchVs: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 8,
  },
  matchResult: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyCard: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '600',
  },
  tourneyList: {
    gap: 10,
  },
  tourneyCard: {
    padding: 14,
  },
  tourneyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tourneyName: {
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
    marginRight: 6,
  },
  tourneyDates: {
    fontSize: 12,
    fontWeight: '600',
  },
});
