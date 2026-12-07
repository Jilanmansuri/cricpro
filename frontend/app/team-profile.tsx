import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../components/Theme';
import Card from '../components/Card';
import Avatar from '../components/Avatar';
import TeamLogo from '../components/TeamLogo';
import { ErrorStateView, ListSkeletonGroup } from '../components/StateViews';
import api from '../services/api';

interface TeamPlayerStat {
  playerId: string;
  name: string;
  fullName: string;
  role: string;
  matches: number;
  batting: {
    innings: number;
    notOuts: number;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    highestScore: number;
    highestLabel: string;
    average: number;
    strikeRate: number;
    fifties: number;
    hundreds: number;
  };
  bowling: {
    innings: number;
    overs: number;
    maidens: number;
    runsConceded: number;
    wickets: number;
    economy: number;
    average: number;
    bestFigures: string;
    threeWickets: number;
    fiveWickets: number;
  };
  fielding: {
    catches: number;
    stumpings: number;
    runOuts: number;
  };
}

export default function TeamProfileScreen() {
  const { id, tournamentId, teamName } = useLocalSearchParams<{
    id: string;
    tournamentId?: string;
    teamName?: string;
  }>();
  const teamIdParam = Array.isArray(id) ? id[0] : id;
  const tourneyParam = Array.isArray(tournamentId) ? tournamentId[0] : tournamentId;

  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [team, setTeam] = useState<any | null>(null);
  const [players, setPlayers] = useState<TeamPlayerStat[]>([]);
  const [matches, setMatches] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'batting' | 'bowling' | 'fielding' | 'matches'>('batting');

  const requestSeqRef = useRef(0);

  const fetchTeamStats = useCallback(async () => {
    if (!teamIdParam) {
      setIsLoading(false);
      setErrorMsg('No team identifier specified.');
      return;
    }
    const seq = ++requestSeqRef.current;
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const url = tourneyParam
        ? `/teams/${teamIdParam}/player-stats?tournamentId=${tourneyParam}`
        : `/teams/${teamIdParam}/player-stats`;
      const res = await api.get(url);
      if (seq !== requestSeqRef.current) return;
      if (res.data?.success && res.data.data) {
        setTeam(res.data.data.team);
        setPlayers(res.data.data.players || []);
        setMatches(res.data.data.matches || []);
      }
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return;
      setErrorMsg(err?.response?.data?.message || 'Unable to load team profile.');
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [teamIdParam, tourneyParam]);

  useFocusEffect(
    useCallback(() => {
      fetchTeamStats();
    }, [fetchTeamStats])
  );

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <ListSkeletonGroup count={5} itemHeight={86} />
      </View>
    );
  }

  if (errorMsg && !team) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <ErrorStateView message={errorMsg} onRetry={fetchTeamStats} />
      </View>
    );
  }

  if (!team) {
    return (
      <View style={[styles.errorContainer, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <Text style={{ color: colors.textMuted, marginBottom: 12 }}>Team details could not be found.</Text>
        <TouchableOpacity
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(drawer)/ipl' as any))}
          style={{ paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.primary, borderRadius: 8 }}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>← Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const batters = [...players]
    .filter((p) => p.batting.innings > 0 || p.matches === 0)
    .sort((a, b) => b.batting.runs - a.batting.runs || b.batting.strikeRate - a.batting.strikeRate);

  const bowlers = [...players]
    .filter((p) => p.bowling.innings > 0 || p.bowling.wickets > 0)
    .sort((a, b) => b.bowling.wickets - a.bowling.wickets || a.bowling.economy - b.bowling.economy);

  const fielders = [...players]
    .filter((p) => p.fielding.catches + p.fielding.stumpings + p.fielding.runOuts > 0)
    .sort(
      (a, b) =>
        b.fielding.catches + b.fielding.stumpings + b.fielding.runOuts -
        (a.fielding.catches + a.fielding.stumpings + a.fielding.runOuts)
    );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Top Nav Header */}
      <View
        style={[
          styles.navHeader,
          {
            borderBottomColor: colors.border,
            paddingTop: insets.top + (Platform.OS === 'ios' ? 8 : 12),
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(drawer)/ipl' as any))}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.navTitle, { color: colors.text }]} numberOfLines={1}>
          {team.shortName || teamName || 'Team Stats'}
        </Text>
        <TouchableOpacity
          onPress={() => router.push({ pathname: '/team-h2h' as any, params: { teamId: team._id } })}
        >
          <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>H2H →</Text>
        </TouchableOpacity>
      </View>

      {/* Team Hero Card */}
      <Card style={styles.headerCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, width: '100%' }}>
          <TeamLogo
            teamName={team.name}
            shortName={team.shortName}
            teamId={team.teamId}
            logoUrl={team.logo}
            size={56}
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.teamName, { color: colors.text }]}>{team.name}</Text>
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800', marginTop: 2 }}>
              Sirf {team.shortName || team.name} ke liye khele gaye stats ({players.length} Players)
            </Text>
          </View>
        </View>

        <View style={[styles.recordRow, { borderTopColor: colors.border }]}>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: colors.text }]}>{team.stats?.matches ?? 0}</Text>
            <Text style={[styles.statLbl, { color: colors.textMuted }]}>Played</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: '#10B981' }]}>{team.stats?.wins ?? 0}</Text>
            <Text style={[styles.statLbl, { color: colors.textMuted }]}>Won</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: '#EF4444' }]}>{team.stats?.losses ?? 0}</Text>
            <Text style={[styles.statLbl, { color: colors.textMuted }]}>Lost</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: (team.stats?.nrr ?? 0) >= 0 ? '#10B981' : '#EF4444' }]}>
              {(team.stats?.nrr ?? 0) >= 0 ? `+${Number(team.stats?.nrr ?? 0).toFixed(3)}` : Number(team.stats?.nrr ?? 0).toFixed(3)}
            </Text>
            <Text style={[styles.statLbl, { color: colors.textMuted }]}>NRR</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: colors.primary }]}>{team.stats?.points ?? 0}</Text>
            <Text style={[styles.statLbl, { color: colors.textMuted }]}>PTS</Text>
          </View>
        </View>
      </Card>

      {/* Tabs */}
      <View style={[styles.tabBar, { borderBottomColor: colors.border }]}>
        {[
          { key: 'batting', label: '🏏 BATTING' },
          { key: 'bowling', label: '🎯 BOWLING' },
          { key: 'fielding', label: '🧤 FIELDING' },
          { key: 'matches', label: `MATCHES (${matches.length})` },
        ].map((tab) => (
          <TouchableOpacity
            key={tab.key}
            onPress={() => setActiveTab(tab.key as any)}
            style={[styles.tabItem, activeTab === tab.key && { borderBottomColor: colors.primary }]}
          >
            <Text
              style={[
                styles.tabLabel,
                { color: activeTab === tab.key ? colors.primary : colors.textMuted },
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 28 }]}>
        {/* TAB 1: Team Batters */}
        {activeTab === 'batting' && (
          <View style={{ gap: 10 }}>
            {batters.length === 0 ? (
              <Card style={styles.emptyState}>
                <Text style={{ color: colors.textMuted, textAlign: 'center' }}>
                  {team.name} ke batting stats abhi record nahi huye hain.
                </Text>
              </Card>
            ) : (
              batters.map((item, idx) => (
                <TouchableOpacity
                  key={item.playerId}
                  onPress={() => router.push({ pathname: '/player-career', params: { id: item.playerId } })}
                  activeOpacity={0.8}
                >
                  <Card style={styles.playerCard}>
                    <View style={styles.playerHeaderRow}>
                      <Text style={{ color: colors.primary, fontWeight: '900', width: 24 }}>#{idx + 1}</Text>
                      <Avatar name={item.fullName || item.name} size={36} />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={[styles.playerName, { color: colors.text }]} numberOfLines={1}>
                          {item.fullName || item.name}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                          {item.matches}M • {item.batting.innings} Inn • HS: {item.batting.highestLabel || 0}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ color: colors.primary, fontSize: 18, fontWeight: '900' }}>
                          {item.batting.runs}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '700' }}>RUNS</Text>
                      </View>
                    </View>

                    <View style={[styles.miniStatsRow, { borderTopColor: colors.border }]}>
                      <Text style={[styles.miniStat, { color: colors.textMuted }]}>
                        Avg: <Text style={{ color: colors.text, fontWeight: '800' }}>{item.batting.average}</Text>
                      </Text>
                      <Text style={[styles.miniStat, { color: colors.textMuted }]}>
                        SR: <Text style={{ color: colors.text, fontWeight: '800' }}>{item.batting.strikeRate}</Text>
                      </Text>
                      <Text style={[styles.miniStat, { color: colors.textMuted }]}>
                        4s/6s: <Text style={{ color: colors.text, fontWeight: '800' }}>{item.batting.fours}/{item.batting.sixes}</Text>
                      </Text>
                      <Text style={[styles.miniStat, { color: colors.textMuted }]}>
                        50/100: <Text style={{ color: colors.text, fontWeight: '800' }}>{item.batting.fifties}/{item.batting.hundreds}</Text>
                      </Text>
                    </View>
                  </Card>
                </TouchableOpacity>
              ))
            )}
          </View>
        )}

        {/* TAB 2: Team Bowlers */}
        {activeTab === 'bowling' && (
          <View style={{ gap: 10 }}>
            {bowlers.length === 0 ? (
              <Card style={styles.emptyState}>
                <Text style={{ color: colors.textMuted, textAlign: 'center' }}>
                  {team.name} ke bowling stats abhi record nahi huye hain.
                </Text>
              </Card>
            ) : (
              bowlers.map((item, idx) => (
                <TouchableOpacity
                  key={item.playerId}
                  onPress={() => router.push({ pathname: '/player-career', params: { id: item.playerId } })}
                  activeOpacity={0.8}
                >
                  <Card style={styles.playerCard}>
                    <View style={styles.playerHeaderRow}>
                      <Text style={{ color: '#A855F7', fontWeight: '900', width: 24 }}>#{idx + 1}</Text>
                      <Avatar name={item.fullName || item.name} size={36} />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={[styles.playerName, { color: colors.text }]} numberOfLines={1}>
                          {item.fullName || item.name}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                          {item.bowling.innings} Inn • {item.bowling.overs} Ov • Best: {item.bowling.bestFigures}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ color: '#A855F7', fontSize: 18, fontWeight: '900' }}>
                          {item.bowling.wickets}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '700' }}>WKTS</Text>
                      </View>
                    </View>

                    <View style={[styles.miniStatsRow, { borderTopColor: colors.border }]}>
                      <Text style={[styles.miniStat, { color: colors.textMuted }]}>
                        Econ: <Text style={{ color: colors.text, fontWeight: '800' }}>{item.bowling.economy}</Text>
                      </Text>
                      <Text style={[styles.miniStat, { color: colors.textMuted }]}>
                        Avg: <Text style={{ color: colors.text, fontWeight: '800' }}>{item.bowling.average}</Text>
                      </Text>
                      <Text style={[styles.miniStat, { color: colors.textMuted }]}>
                        Runs: <Text style={{ color: colors.text, fontWeight: '800' }}>{item.bowling.runsConceded}</Text>
                      </Text>
                      <Text style={[styles.miniStat, { color: colors.textMuted }]}>
                        3W/5W: <Text style={{ color: colors.text, fontWeight: '800' }}>{item.bowling.threeWickets}/{item.bowling.fiveWickets}</Text>
                      </Text>
                    </View>
                  </Card>
                </TouchableOpacity>
              ))
            )}
          </View>
        )}

        {/* TAB 3: Team Fielding */}
        {activeTab === 'fielding' && (
          <View style={{ gap: 10 }}>
            {fielders.length === 0 ? (
              <Card style={styles.emptyState}>
                <Text style={{ color: colors.textMuted, textAlign: 'center' }}>
                  {team.name} ke fielding stats abhi record nahi huye hain.
                </Text>
              </Card>
            ) : (
              fielders.map((item, idx) => (
                <TouchableOpacity
                  key={item.playerId}
                  onPress={() => router.push({ pathname: '/player-career', params: { id: item.playerId } })}
                  activeOpacity={0.8}
                >
                  <Card style={styles.playerCard}>
                    <View style={styles.playerHeaderRow}>
                      <Text style={{ color: '#10B981', fontWeight: '900', width: 24 }}>#{idx + 1}</Text>
                      <Avatar name={item.fullName || item.name} size={36} />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={[styles.playerName, { color: colors.text }]} numberOfLines={1}>
                          {item.fullName || item.name}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                          {item.matches} Matches for {team.shortName || team.name}
                        </Text>
                      </View>
                      <Text style={{ color: '#10B981', fontWeight: '900', fontSize: 14 }}>
                        {item.fielding.catches}C • {item.fielding.stumpings}St • {item.fielding.runOuts}RO
                      </Text>
                    </View>
                  </Card>
                </TouchableOpacity>
              ))
            )}
          </View>
        )}

        {/* TAB 4: Team Matches */}
        {activeTab === 'matches' && (
          <View style={{ gap: 10 }}>
            {matches.length === 0 ? (
              <Card style={styles.emptyState}>
                <Text style={{ color: colors.textMuted, textAlign: 'center' }}>
                  {team.name} ka abhi koi match record nahi hai.
                </Text>
              </Card>
            ) : (
              matches.map((m) => (
                <TouchableOpacity
                  key={m._id}
                  onPress={() => router.push({ pathname: '/match-details', params: { id: m._id } })}
                  activeOpacity={0.8}
                >
                  <Card style={styles.playerCard}>
                    <Text style={{ color: colors.textMuted, fontSize: 11, marginBottom: 4 }}>
                      {m.date ? new Date(m.date).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'Recent'} • {m.venueId?.name || ''}
                    </Text>
                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>
                      {m.teamA?.shortName || m.teamA?.name} ({m.teamAScore?.runs ?? 0}/{m.teamAScore?.wickets ?? 0}) vs{' '}
                      {m.teamB?.shortName || m.teamB?.name} ({m.teamBScore?.runs ?? 0}/{m.teamBScore?.wickets ?? 0})
                    </Text>
                    {m.result ? (
                      <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800', marginTop: 6 }}>
                        🏆 {m.result}
                      </Text>
                    ) : null}
                  </Card>
                </TouchableOpacity>
              ))
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  navHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  navTitle: { fontSize: 16, fontWeight: '800', maxWidth: '60%' },
  headerCard: { margin: 16, marginBottom: 10, padding: 14 },
  teamName: { fontSize: 18, fontWeight: '900' },
  recordRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  statBox: { alignItems: 'center' },
  statVal: { fontSize: 15, fontWeight: '900' },
  statLbl: { fontSize: 10, fontWeight: '700', marginTop: 2 },
  tabBar: { flexDirection: 'row', borderBottomWidth: 1, marginHorizontal: 12 },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabLabel: { fontSize: 10.5, fontWeight: '800' },
  scrollContent: { padding: 16 },
  playerCard: { padding: 12 },
  playerHeaderRow: { flexDirection: 'row', alignItems: 'center' },
  playerName: { fontSize: 15, fontWeight: '800' },
  miniStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  miniStat: { fontSize: 11 },
  emptyState: { padding: 28, alignItems: 'center' },
});
