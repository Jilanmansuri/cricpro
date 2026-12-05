import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
  Platform,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../../components/Theme';
import { useDrawerStore } from '../../store/drawerStore';
import Card from '../../components/Card';
import TeamLogo from '../../components/TeamLogo';
import api from '../../services/api';

const HamburgerIcon = ({ color }: { color: string }) => (
  <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
    <Path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z" fill={color} />
  </Svg>
);

type IplTab = 'teams' | 'points' | 'playoffs' | 'matches' | 'leaders' | 'h2h';
type PlayoffSlot = 'qualifier1' | 'eliminator' | 'qualifier2' | 'final';

export default function IplDrawerScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const openDrawer = useDrawerStore((state) => state.openDrawer);

  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [activeTab, setActiveTab] = useState<IplTab>('teams');

  const [iplTeams, setIplTeams] = useState<any[]>([]);
  const [pointsTable, setPointsTable] = useState<any[]>([]);
  const [iplMatches, setIplMatches] = useState<any[]>([]);
  const [leaders, setLeaders] = useState<any>({
    orangeCap: [],
    purpleCap: [],
    mostSixes: [],
    bestStrikeRate: [],
    mostCatches: [],
    mvps: [],
  });
  const [cskH2H, setCskH2H] = useState<any[]>([]);
  const [playoffs, setPlayoffs] = useState<any>(null);

  const [tournaments, setTournaments] = useState<any[]>([]);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string | null>(null);

  // NRR Calculator states
  const [calcTeamId, setCalcTeamId] = useState<string>('IPL_CSK');
  const [calcTargetRank, setCalcTargetRank] = useState<4 | 2 | 1>(4);
  const [calcMyRuns, setCalcMyRuns] = useState<string>('190');
  const [calcOppRuns, setCalcOppRuns] = useState<string>('170');
  const [calcOvers, setCalcOvers] = useState<string>('20');

  // Playoff stage link modal
  const [stageModalSlot, setStageModalSlot] = useState<PlayoffSlot | null>(null);
  const [isLinkingStage, setIsLinkingStage] = useState(false);

  const fetchIplData = useCallback(
    async (tourneyId: string | null = selectedTournamentId, isRefresh = false) => {
      try {
        if (!isRefresh) setIsLoading(true);
        const query = tourneyId ? `/teams/ipl/overview?tournamentId=${tourneyId}` : '/teams/ipl/overview';
        const [overviewRes, tourneyRes] = await Promise.all([
          api.get(query),
          api.get('/tournaments').catch(() => ({ data: { success: false, data: [] } })),
        ]);

        if (overviewRes.data?.success && overviewRes.data.data) {
          const d = overviewRes.data.data;
          setIplTeams(d.teams || []);
          setPointsTable(d.pointsTable || []);
          setIplMatches(d.matches || []);
          if (d.leaders) setLeaders(d.leaders);
          setCskH2H(d.cskH2H || []);
          setPlayoffs(d.playoffs || null);
        }

        if (tourneyRes.data?.success && Array.isArray(tourneyRes.data.data)) {
          setTournaments(tourneyRes.data.data);
        }
      } catch (err) {
        console.error('Error loading IPL hub:', err);
      } finally {
        setIsLoading(false);
        setRefreshing(false);
      }
    },
    [selectedTournamentId]
  );

  useFocusEffect(
    useCallback(() => {
      fetchIplData(selectedTournamentId);
    }, [fetchIplData, selectedTournamentId])
  );

  const openTeamPlayerStats = (team: any) => {
    const tId = team?._id || team?.team?._id;
    const tName = team?.name || team?.team?.name || 'Team';
    if (!tId) return;
    router.push({
      pathname: '/team-profile',
      params: {
        id: String(tId),
        teamName: tName,
        ...(selectedTournamentId ? { tournamentId: selectedTournamentId } : {}),
      },
    } as any);
  };

  const handleExportSeasonPdf = async () => {
    setIsExportingPdf(true);
    try {
      const url = selectedTournamentId
        ? `/teams/ipl/export?format=pdf&base64=true&tournamentId=${selectedTournamentId}`
        : '/teams/ipl/export?format=pdf&base64=true';
      const res = await api.get(url);
      const base64Data = res.data?.base64;
      const filename = res.data?.filename || `cricpro_ipl_season_report.pdf`;

      if (!base64Data) {
        throw new Error('Server did not return PDF data.');
      }

      if (Platform.OS === 'web') {
        const byteCharacters = atob(base64Data);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const blob = new Blob([new Uint8Array(byteNumbers)], { type: 'application/pdf' });
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(blobUrl);
        Alert.alert('Exported', `IPL Season Report downloaded as ${filename}`);
      } else {
        const fileUri = `${FileSystem.documentDirectory}${filename}`;
        await FileSystem.writeAsStringAsync(fileUri, base64Data, {
          encoding: FileSystem.EncodingType.Base64,
        });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri, {
            mimeType: 'application/pdf',
            dialogTitle: 'Share IPL Season Report PDF',
            UTI: 'com.adobe.pdf',
          });
        } else {
          Alert.alert('Saved', `PDF saved to ${filename}`);
        }
      }
    } catch (err: any) {
      Alert.alert('Export Error', err.response?.data?.message || err.message || 'Could not export IPL PDF');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleAssignMatchStage = async (matchId: string, stage: PlayoffSlot | 'league') => {
    setIsLinkingStage(true);
    try {
      const res = await api.patch(`/matches/${matchId}/stage`, { stage });
      if (res.data?.success) {
        setStageModalSlot(null);
        await fetchIplData(selectedTournamentId, true);
        Alert.alert('Updated', 'Playoff bracket updated!');
      }
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || err.message || 'Could not update match stage');
    } finally {
      setIsLinkingStage(false);
    }
  };

  // NRR Qualification Calculator computation
  const nrrProjection = useMemo(() => {
    if (pointsTable.length === 0) return null;
    const myRow =
      pointsTable.find((r) => r.team?.teamId === calcTeamId || r.team?._id === calcTeamId) ||
      pointsTable[0];
    if (!myRow) return null;

    const targetRow = pointsTable[Math.min(calcTargetRank - 1, pointsTable.length - 1)];
    const rFor = Number(myRow.totalRunsScored || 0);
    const oFaced = Number(myRow.totalOversFaced || 0);
    const rAgainst = Number(myRow.totalRunsConceded || 0);
    const oBowled = Number(myRow.totalOversBowled || 0);

    const myR = Math.max(0, Number(calcMyRuns) || 0);
    const oppR = Math.max(0, Number(calcOppRuns) || 0);
    const ov = Math.max(1, Number(calcOvers) || 20);

    const newFor = rFor + myR;
    const newFaced = oFaced + ov;
    const newAgainst = rAgainst + oppR;
    const newBowled = oBowled + ov;

    const projectedNrr =
      newFaced > 0 && newBowled > 0
        ? parseFloat((newFor / newFaced - newAgainst / newBowled).toFixed(3))
        : 0;

    // Exact runs margin needed batting first (if myR = 180 over 20 ov) to beat targetRow.nrr
    let requiredMarginRuns: number | null = null;
    if (targetRow && targetRow.team?._id !== myRow.team?._id) {
      const baseScore = Math.max(160, myR || 180);
      for (let margin = 1; margin <= 150; margin++) {
        const testFor = rFor + baseScore;
        const testAgainst = rAgainst + Math.max(0, baseScore - margin);
        const testNrr = testFor / (oFaced + ov) - testAgainst / (oBowled + ov);
        if (testNrr > targetRow.nrr) {
          requiredMarginRuns = margin;
          break;
        }
      }
    }

    // Exact chase overs needed chasing 180 to beat targetRow.nrr
    let maxChaseOvers: string | null = null;
    if (targetRow && targetRow.team?._id !== myRow.team?._id) {
      const chaseRuns = Math.max(120, oppR || 170) + 1;
      for (let balls = ov * 6; balls >= 30; balls--) {
        const chaseOv = balls / 6;
        const testNrr = (rFor + chaseRuns) / (oFaced + chaseOv) - (rAgainst + (chaseRuns - 1)) / (oBowled + ov);
        if (testNrr > targetRow.nrr) {
          const full = Math.floor(balls / 6);
          const rem = balls % 6;
          maxChaseOvers = `${full}.${rem}`;
          break;
        }
      }
    }

    return {
      myRow,
      targetRow,
      projectedNrr,
      requiredMarginRuns,
      maxChaseOvers,
    };
  }, [pointsTable, calcTeamId, calcTargetRank, calcMyRuns, calcOppRuns, calcOvers]);

  const cskTeam = iplTeams.find(
    (t) => t.teamId === 'IPL_CSK' || (t.name || '').toLowerCase().includes('chennai')
  );
  const cskLive = cskTeam?.liveStats || { played: 0, won: 0, lost: 0, nrr: 0, points: 0 };

  const renderBracketSlot = (
    slotKey: PlayoffSlot,
    title: string,
    accent: string,
    slotData: any,
    fallbackLabelA: string,
    fallbackLabelB: string
  ) => {
    const teamA = slotData?.match?.teamA || slotData?.seedA;
    const teamB = slotData?.match?.teamB || slotData?.seedB;
    const match = slotData?.match;
    return (
      <Card style={[styles.bracketCard, { borderLeftWidth: 4, borderLeftColor: accent }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ color: accent, fontSize: 12, fontWeight: '900', letterSpacing: 0.5 }}>{title}</Text>
          <TouchableOpacity
            onPress={() => setStageModalSlot(slotKey)}
            style={{ backgroundColor: accent + '20', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12 }}
          >
            <Text style={{ color: accent, fontSize: 10.5, fontWeight: '800' }}>
              {match ? 'Change Match' : '+ Link Match'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.bracketTeams}>
          <View style={styles.bracketTeamRow}>
            {teamA ? (
              <TeamLogo teamName={teamA.name} shortName={teamA.shortName} teamId={teamA.teamId} size={22} />
            ) : null}
            <Text style={[styles.bracketTeamName, { color: colors.text }]} numberOfLines={1}>
              {teamA ? teamA.name : fallbackLabelA}
            </Text>
            {match?.teamAScore ? (
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }}>
                {match.teamAScore.runs}/{match.teamAScore.wickets} ({match.teamAScore.overs})
              </Text>
            ) : null}
          </View>

          <View style={[styles.bracketTeamRow, { marginTop: 6 }]}>
            {teamB ? (
              <TeamLogo teamName={teamB.name} shortName={teamB.shortName} teamId={teamB.teamId} size={22} />
            ) : null}
            <Text style={[styles.bracketTeamName, { color: colors.text }]} numberOfLines={1}>
              {teamB ? teamB.name : fallbackLabelB}
            </Text>
            {match?.teamBScore ? (
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }}>
                {match.teamBScore.runs}/{match.teamBScore.wickets} ({match.teamBScore.overs})
              </Text>
            ) : null}
          </View>
        </View>

        {match?.result ? (
          <TouchableOpacity
            onPress={() => router.push({ pathname: '/match-details', params: { id: match._id } })}
            style={{ marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.border }}
          >
            <Text style={{ color: accent, fontSize: 12, fontWeight: '800' }}>🏆 {match.result} →</Text>
          </TouchableOpacity>
        ) : (
          <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 6 }}>
            Match khelne ke baad &quot;+ Link Match&quot; se result add karein.
          </Text>
        )}
      </Card>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            borderBottomColor: colors.border,
            paddingTop: insets.top + (Platform.OS === 'ios' ? 8 : 12),
          },
        ]}
      >
        <TouchableOpacity onPress={openDrawer} style={styles.headerBtn}>
          <HamburgerIcon color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>IPL Hub</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TouchableOpacity
            style={[styles.pdfBtn, { borderColor: colors.primary, backgroundColor: colors.primary + '16' }]}
            onPress={handleExportSeasonPdf}
            disabled={isExportingPdf}
          >
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>
              {isExportingPdf ? 'PDF...' : '📄 PDF'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.scanBtn, { backgroundColor: colors.primary }]}
            onPress={() =>
              router.push({
                pathname: '/(drawer)/(tabs)/upload',
                params: selectedTournamentId ? { tournamentId: selectedTournamentId } : {},
              } as any)
            }
          >
            <Text style={styles.scanBtnText}>+ Scan</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Optional Tournament Season Filter */}
      {tournaments.length > 0 && (
        <View style={[styles.filterStrip, { borderBottomColor: colors.border }]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
          >
            <TouchableOpacity
              onPress={() => {
                setSelectedTournamentId(null);
                fetchIplData(null);
              }}
              style={[
                styles.filterPill,
                { borderColor: colors.border, backgroundColor: colors.surface },
                !selectedTournamentId && { backgroundColor: colors.primary, borderColor: colors.primary },
              ]}
            >
              <Text
                style={{
                  color: !selectedTournamentId ? '#fff' : colors.textMuted,
                  fontSize: 12,
                  fontWeight: '800',
                }}
              >
                All IPL Matches
              </Text>
            </TouchableOpacity>
            {tournaments.map((t) => {
              const active = selectedTournamentId === t._id;
              return (
                <TouchableOpacity
                  key={t._id}
                  onPress={() => {
                    setSelectedTournamentId(t._id);
                    fetchIplData(t._id);
                  }}
                  style={[
                    styles.filterPill,
                    { borderColor: colors.border, backgroundColor: colors.surface },
                    active && { backgroundColor: colors.primary, borderColor: colors.primary },
                  ]}
                >
                  <Text style={{ color: active ? '#fff' : colors.text, fontSize: 12, fontWeight: '700' }}>
                    🏆 {t.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {isLoading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 28 }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchIplData(selectedTournamentId, true);
              }}
              tintColor={colors.primary}
            />
          }
        >
          {/* Featured My Team Card: CSK */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => cskTeam && openTeamPlayerStats(cskTeam)}
            disabled={!cskTeam}
          >
            <Card style={[styles.heroCard, { borderColor: '#F59E0B70', borderWidth: 1.5 }]}>
              <View style={styles.heroTop}>
                <TeamLogo
                  teamName={cskTeam?.name || 'Chennai Super Kings'}
                  shortName={cskTeam?.shortName || 'CSK'}
                  teamId="IPL_CSK"
                  size={48}
                />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[styles.heroBadge, { backgroundColor: '#F59E0B22', color: '#F59E0B' }]}>
                      MY TEAM
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700' }}>
                      Tap for CSK Player Stats
                    </Text>
                  </View>
                  <Text style={[styles.heroTitle, { color: colors.text }]}>
                    {cskTeam?.name || 'Chennai Super Kings'}
                  </Text>
                </View>
                <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 18 }}>→</Text>
              </View>

              <View style={[styles.heroStatsRow, { borderTopColor: colors.border }]}>
                <View style={styles.heroStatItem}>
                  <Text style={[styles.heroStatVal, { color: colors.text }]}>{cskLive.played}</Text>
                  <Text style={[styles.heroStatLbl, { color: colors.textMuted }]}>Played</Text>
                </View>
                <View style={styles.heroStatItem}>
                  <Text style={[styles.heroStatVal, { color: '#10B981' }]}>{cskLive.won}</Text>
                  <Text style={[styles.heroStatLbl, { color: colors.textMuted }]}>Won</Text>
                </View>
                <View style={styles.heroStatItem}>
                  <Text style={[styles.heroStatVal, { color: '#EF4444' }]}>{cskLive.lost}</Text>
                  <Text style={[styles.heroStatLbl, { color: colors.textMuted }]}>Lost</Text>
                </View>
                <View style={styles.heroStatItem}>
                  <Text style={[styles.heroStatVal, { color: colors.primary }]}>{cskLive.points}</Text>
                  <Text style={[styles.heroStatLbl, { color: colors.textMuted }]}>PTS</Text>
                </View>
              </View>
            </Card>
          </TouchableOpacity>

          {/* Horizontal Scrollable 6 Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 14, borderBottomWidth: 1, borderBottomColor: colors.border }}
            contentContainerStyle={{ gap: 4 }}
          >
            {[
              { key: 'teams', label: `🏟️ TEAMS (${iplTeams.length})` },
              { key: 'points', label: '📊 POINTS TABLE' },
              { key: 'playoffs', label: '🏆 PLAYOFFS' },
              { key: 'matches', label: `🏏 MATCHES (${iplMatches.length})` },
              { key: 'leaders', label: '🧡💜 CAPS & LEADERS' },
              { key: 'h2h', label: '🤝 CSK H2H' },
            ].map((tab) => (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setActiveTab(tab.key as IplTab)}
                style={[
                  styles.scrollTabItem,
                  activeTab === tab.key && { borderBottomColor: colors.primary },
                ]}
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
          </ScrollView>

          {/* TAB 1: All IPL Teams */}
          {activeTab === 'teams' && (
            <View style={{ gap: 10 }}>
              <Text style={[styles.helperHint, { color: colors.textMuted }]}>
                Kisi bhi team pe tap karein sirf us team ke players ke stats dekhne ke liye:
              </Text>
              {iplTeams.map((team) => {
                const st = team.liveStats || { played: 0, won: 0, lost: 0, points: 0, nrr: 0 };
                const isCsk = team.teamId === 'IPL_CSK';
                return (
                  <TouchableOpacity
                    key={team._id}
                    onPress={() => openTeamPlayerStats(team)}
                    activeOpacity={0.8}
                  >
                    <Card
                      style={[
                        styles.listCard,
                        isCsk && { borderColor: '#F59E0B50', borderWidth: 1 },
                      ]}
                    >
                      <View style={styles.row}>
                        <TeamLogo
                          teamName={team.name}
                          shortName={team.shortName}
                          teamId={team.teamId}
                          logoUrl={team.logoUrl || team.logo}
                          size={40}
                        />
                        <View style={{ flex: 1, marginLeft: 12 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={[styles.itemTitle, { color: colors.text }]} numberOfLines={1}>
                              {team.name}
                            </Text>
                            {isCsk ? <Text style={{ fontSize: 10, fontWeight: '900', color: '#F59E0B' }}>★</Text> : null}
                          </View>
                          <Text style={[styles.itemSub, { color: colors.textMuted }]}>
                            {team.shortName || team.abbreviation || team.teamId} • {st.played}M • {st.won}W • {st.lost}L • {st.points} PTS
                          </Text>
                        </View>
                        <View style={[styles.playersPill, { backgroundColor: colors.primary + '15' }]}>
                          <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>
                            Players →
                          </Text>
                        </View>
                      </View>
                    </Card>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* TAB 2: IPL Points Table + NRR Qualification Calculator */}
          {activeTab === 'points' && (
            <View>
              <Text style={[styles.helperHint, { color: colors.textMuted }]}>
                Team row pe tap karke sirf us team ke players ke stats dekhein:
              </Text>
              <Card style={{ padding: 0, overflow: 'hidden' }}>
                <View style={[styles.tableHeader, { borderBottomColor: colors.border }]}>
                  <Text style={[styles.hCell, { width: 24, textAlign: 'left', color: colors.textMuted }]}>#</Text>
                  <Text style={[styles.hCell, { flex: 2.3, textAlign: 'left', color: colors.textMuted }]}>Team</Text>
                  <Text style={[styles.hCell, { color: colors.textMuted }]}>P</Text>
                  <Text style={[styles.hCell, { color: colors.textMuted }]}>W</Text>
                  <Text style={[styles.hCell, { color: colors.textMuted }]}>L</Text>
                  <Text style={[styles.hCell, { color: colors.textMuted }]}>T</Text>
                  <Text style={[styles.hCell, { flex: 1.4, color: colors.textMuted }]}>NRR</Text>
                  <Text style={[styles.hCell, { color: colors.textMuted }]}>PTS</Text>
                </View>

                {pointsTable.map((row, idx) => {
                  const isPlayoffZone = idx < 4;
                  const isCsk = row.team?.teamId === 'IPL_CSK';
                  return (
                    <TouchableOpacity
                      key={row.team?._id || idx}
                      onPress={() => openTeamPlayerStats(row.team)}
                      activeOpacity={0.75}
                    >
                      <View
                        style={[
                          styles.tableRow,
                          {
                            borderBottomColor: colors.border,
                            borderBottomWidth: idx === 3 ? 2 : 1,
                            backgroundColor: isCsk ? '#F59E0B0D' : 'transparent',
                          },
                          idx === 3 && { borderBottomColor: '#10B98160' },
                        ]}
                      >
                        <View style={{ width: 24 }}>
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '900',
                              color: isPlayoffZone ? '#10B981' : colors.textMuted,
                            }}
                          >
                            {idx + 1}
                          </Text>
                        </View>
                        <View style={{ flex: 2.3, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <TeamLogo
                            teamName={row.team?.name}
                            shortName={row.team?.shortName}
                            teamId={row.team?.teamId}
                            logoUrl={row.team?.logo}
                            size={22}
                          />
                          <Text
                            style={{
                              fontSize: 13,
                              fontWeight: isCsk ? '900' : '700',
                              color: isCsk ? '#F59E0B' : colors.text,
                              flex: 1,
                            }}
                            numberOfLines={1}
                          >
                            {row.team?.shortName || row.team?.name}
                          </Text>
                        </View>
                        <Text style={[styles.rCell, { color: colors.text }]}>{row.played}</Text>
                        <Text style={[styles.rCell, { color: colors.text }]}>{row.won}</Text>
                        <Text style={[styles.rCell, { color: colors.textMuted }]}>{row.lost}</Text>
                        <Text style={[styles.rCell, { color: colors.textMuted }]}>{row.tied}</Text>
                        <Text
                          style={[
                            styles.rCell,
                            {
                              flex: 1.4,
                              color: row.nrr >= 0 ? '#10B981' : '#EF4444',
                              fontWeight: '700',
                            },
                          ]}
                        >
                          {row.nrr >= 0 ? `+${row.nrr.toFixed(3)}` : row.nrr.toFixed(3)}
                        </Text>
                        <Text style={[styles.rCell, { color: colors.primary, fontWeight: '900' }]}>
                          {row.points}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </Card>
              <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 8, textAlign: 'center' }}>
                Top 4 teams (green rank) qualify for Playoffs
              </Text>

              {/* Playoff & NRR Qualification Calculator */}
              {nrrProjection && (
                <Card style={{ marginTop: 16, padding: 14 }}>
                  <Text style={{ color: colors.text, fontSize: 15, fontWeight: '900', marginBottom: 4 }}>
                    🧮 Playoff & NRR Qualification Calculator
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11, marginBottom: 12 }}>
                    Check karo agle match me jeetne se NRR aur Playoff position par kya asar padega
                  </Text>

                  <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '800', marginBottom: 6 }}>
                    SELECT TEAM & TARGET RANK
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 10 }}>
                    {pointsTable.map((r) => {
                      const active = r.team?._id === nrrProjection.myRow.team?._id;
                      return (
                        <TouchableOpacity
                          key={r.team?._id}
                          onPress={() => setCalcTeamId(r.team?.teamId || r.team?._id)}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 14,
                            borderWidth: 1,
                            borderColor: active ? colors.primary : colors.border,
                            backgroundColor: active ? colors.primary : colors.background,
                          }}
                        >
                          <Text style={{ color: active ? '#fff' : colors.text, fontSize: 11, fontWeight: '800' }}>
                            {r.team?.shortName || r.team?.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                    {([4, 2, 1] as const).map((rank) => (
                      <TouchableOpacity
                        key={rank}
                        onPress={() => setCalcTargetRank(rank)}
                        style={{
                          flex: 1,
                          paddingVertical: 7,
                          borderRadius: 8,
                          borderWidth: 1,
                          alignItems: 'center',
                          borderColor: calcTargetRank === rank ? '#10B981' : colors.border,
                          backgroundColor: calcTargetRank === rank ? '#10B98120' : colors.background,
                        }}
                      >
                        <Text style={{ color: calcTargetRank === rank ? '#10B981' : colors.textMuted, fontSize: 11, fontWeight: '800' }}>
                          {rank === 4 ? 'Top 4 (Playoff)' : rank === 2 ? 'Top 2 (Q1)' : '#1 Rank'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '700', marginBottom: 4 }}>Your Runs</Text>
                      <TextInput
                        style={[styles.calcInput, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
                        value={calcMyRuns}
                        onChangeText={setCalcMyRuns}
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '700', marginBottom: 4 }}>Opp Runs</Text>
                      <TextInput
                        style={[styles.calcInput, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
                        value={calcOppRuns}
                        onChangeText={setCalcOppRuns}
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '700', marginBottom: 4 }}>Overs</Text>
                      <TextInput
                        style={[styles.calcInput, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
                        value={calcOvers}
                        onChangeText={setCalcOvers}
                        keyboardType="numeric"
                      />
                    </View>
                  </View>

                  <View style={{ padding: 10, borderRadius: 10, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                      <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                        Current NRR: <Text style={{ color: colors.text, fontWeight: '800' }}>{nrrProjection.myRow.nrr >= 0 ? `+${nrrProjection.myRow.nrr.toFixed(3)}` : nrrProjection.myRow.nrr.toFixed(3)}</Text>
                      </Text>
                      <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '900' }}>
                        New NRR: {nrrProjection.projectedNrr >= 0 ? `+${nrrProjection.projectedNrr.toFixed(3)}` : nrrProjection.projectedNrr.toFixed(3)}
                      </Text>
                    </View>

                    {nrrProjection.targetRow && nrrProjection.targetRow.team?._id !== nrrProjection.myRow.team?._id ? (
                      <Text style={{ color: colors.text, fontSize: 12, lineHeight: 18 }}>
                        🎯 Target #{calcTargetRank} ({nrrProjection.targetRow.team?.shortName}, NRR {nrrProjection.targetRow.nrr >= 0 ? `+${nrrProjection.targetRow.nrr.toFixed(3)}` : nrrProjection.targetRow.nrr.toFixed(3)}) ko cross karne ke liye:{' '}
                        {nrrProjection.requiredMarginRuns
                          ? `kam se kam ${nrrProjection.requiredMarginRuns} runs se jeetein`
                          : 'badi jeet chahiye'}
                        {nrrProjection.maxChaseOvers
                          ? ` ya chase ${nrrProjection.maxChaseOvers} overs me complete karein.`
                          : '.'}
                      </Text>
                    ) : (
                      <Text style={{ color: '#10B981', fontSize: 12, fontWeight: '700' }}>
                        ✅ {nrrProjection.myRow.team?.shortName} abhi #{calcTargetRank} ya usse upar position par hai!
                      </Text>
                    )}
                  </View>
                </Card>
              )}
            </View>
          )}

          {/* TAB 3: IPL Playoffs Bracket (Q1, Eliminator, Q2, Final) */}
          {activeTab === 'playoffs' && (
            <View style={{ gap: 12 }}>
              {playoffs?.final?.champion && (
                <Card style={{ padding: 16, borderColor: '#F59E0B', borderWidth: 1.5, backgroundColor: '#F59E0B15', alignItems: 'center' }}>
                  <Text style={{ fontSize: 28, marginBottom: 4 }}>🏆</Text>
                  <Text style={{ color: '#F59E0B', fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>
                    IPL TOURNAMENT CHAMPION
                  </Text>
                  <Text style={{ color: colors.text, fontSize: 20, fontWeight: '900', marginTop: 4 }}>
                    {playoffs.final.champion.name}
                  </Text>
                </Card>
              )}

              <Text style={[styles.helperHint, { color: colors.textMuted }]}>
                Points Table ke Top 4 teams automatically Q1 & Eliminator me set hote hain:
              </Text>

              {renderBracketSlot('qualifier1', 'QUALIFIER 1 (#1 vs #2)', '#0284C7', playoffs?.qualifier1, '#1 Rank Team', '#2 Rank Team')}
              {renderBracketSlot('eliminator', 'ELIMINATOR (#3 vs #4)', '#EA580C', playoffs?.eliminator, '#3 Rank Team', '#4 Rank Team')}
              {renderBracketSlot('qualifier2', 'QUALIFIER 2 (Loser Q1 vs Winner EL)', '#8B5CF6', playoffs?.qualifier2, 'Loser of Qualifier 1', 'Winner of Eliminator')}
              {renderBracketSlot('final', '🏆 IPL FINAL (Winner Q1 vs Winner Q2)', '#F59E0B', playoffs?.final, 'Winner of Qualifier 1', 'Winner of Qualifier 2')}
            </View>
          )}

          {/* TAB 4: All IPL Matches */}
          {activeTab === 'matches' && (
            <View style={{ gap: 10 }}>
              {iplMatches.length === 0 ? (
                <Card style={styles.emptyCard}>
                  <Text style={{ color: colors.textMuted, textAlign: 'center', marginBottom: 10 }}>
                    Abhi koi IPL match record nahi hua hai.
                  </Text>
                  <TouchableOpacity
                    style={[styles.ctaBtn, { backgroundColor: colors.primary }]}
                    onPress={() =>
                      router.push({
                        pathname: '/(drawer)/(tabs)/upload',
                        params: selectedTournamentId ? { tournamentId: selectedTournamentId } : {},
                      } as any)
                    }
                  >
                    <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>+ Scan IPL Scorecard</Text>
                  </TouchableOpacity>
                </Card>
              ) : (
                iplMatches.map((m) => (
                  <TouchableOpacity
                    key={m._id}
                    onPress={() => router.push({ pathname: '/match-details', params: { id: m._id } })}
                    activeOpacity={0.8}
                  >
                    <Card style={styles.listCard}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                        <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700' }}>
                          {m.date ? new Date(m.date).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'Recent'}
                          {m.stage && m.stage !== 'league' ? ` • ${String(m.stage).toUpperCase()}` : ''}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 11 }} numberOfLines={1}>
                          {m.tournamentId?.name || m.venueId?.name || 'IPL'}
                        </Text>
                      </View>
                      <View style={styles.scoreRow}>
                        <View style={styles.teamSide}>
                          <TeamLogo teamName={m.teamA?.name} shortName={m.teamA?.shortName} teamId={m.teamA?.teamId} size={22} />
                          <Text style={[styles.matchTeamText, { color: colors.text }]} numberOfLines={1}>
                            {m.teamA?.shortName || m.teamA?.name}
                          </Text>
                        </View>
                        <Text style={[styles.scoreVal, { color: colors.text }]}>
                          {m.teamAScore?.runs ?? 0}/{m.teamAScore?.wickets ?? 0} ({m.teamAScore?.overs ?? 0})
                        </Text>
                      </View>
                      <View style={[styles.scoreRow, { marginTop: 6 }]}>
                        <View style={styles.teamSide}>
                          <TeamLogo teamName={m.teamB?.name} shortName={m.teamB?.shortName} teamId={m.teamB?.teamId} size={22} />
                          <Text style={[styles.matchTeamText, { color: colors.text }]} numberOfLines={1}>
                            {m.teamB?.shortName || m.teamB?.name}
                          </Text>
                        </View>
                        <Text style={[styles.scoreVal, { color: colors.text }]}>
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

          {/* TAB 5: Orange Cap, Purple Cap & IPL Leaders */}
          {activeTab === 'leaders' && (
            <View style={{ gap: 14 }}>
              {/* Hero Cap Holders */}
              {(leaders.orangeCap?.length > 0 || leaders.purpleCap?.length > 0) && (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Card style={{ flex: 1, padding: 12, borderColor: '#F9731660', borderWidth: 1 }}>
                    <Text style={{ color: '#F97316', fontSize: 10, fontWeight: '900' }}>🧡 ORANGE CAP</Text>
                    <Text style={{ color: colors.text, fontSize: 14, fontWeight: '900', marginTop: 4 }} numberOfLines={1}>
                      {leaders.orangeCap?.[0]?.name || '-'}
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
                      {leaders.orangeCap?.[0]?.runs ?? 0} runs • {leaders.orangeCap?.[0]?.teamShortName || 'IPL'}
                    </Text>
                  </Card>
                  <Card style={{ flex: 1, padding: 12, borderColor: '#A855F760', borderWidth: 1 }}>
                    <Text style={{ color: '#A855F7', fontSize: 10, fontWeight: '900' }}>💜 PURPLE CAP</Text>
                    <Text style={{ color: colors.text, fontSize: 14, fontWeight: '900', marginTop: 4 }} numberOfLines={1}>
                      {leaders.purpleCap?.[0]?.name || '-'}
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
                      {leaders.purpleCap?.[0]?.wickets ?? 0} wkts • {leaders.purpleCap?.[0]?.teamShortName || 'IPL'}
                    </Text>
                  </Card>
                </View>
              )}

              {/* Orange Cap Full List */}
              <Card style={{ padding: 0 }}>
                <Text style={[styles.sectionHeader, { color: '#F97316', borderBottomColor: colors.border }]}>
                  🧡 ORANGE CAP — MOST RUNS
                </Text>
                {(leaders.orangeCap || []).length === 0 ? (
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>No IPL batting stats yet.</Text>
                ) : (
                  leaders.orangeCap.map((b: any, idx: number) => (
                    <TouchableOpacity
                      key={b.playerId || idx}
                      onPress={() => router.push({ pathname: '/player-career', params: { id: String(b.playerId) } })}
                      style={[styles.leaderRow, { borderBottomColor: colors.border }]}
                    >
                      <Text style={{ color: '#F97316', fontWeight: '900', width: 26 }}>#{idx + 1}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.leaderName, { color: colors.text }]} numberOfLines={1}>{b.name}</Text>
                        <Text style={{ color: colors.textMuted, fontSize: 10 }}>
                          {b.teamShortName} • {b.matches}M • SR {b.strikeRate} • 6s: {b.sixes}
                        </Text>
                      </View>
                      <Text style={{ color: colors.text, fontWeight: '900', fontSize: 14 }}>{b.runs} R</Text>
                    </TouchableOpacity>
                  ))
                )}
              </Card>

              {/* Purple Cap Full List */}
              <Card style={{ padding: 0 }}>
                <Text style={[styles.sectionHeader, { color: '#A855F7', borderBottomColor: colors.border }]}>
                  💜 PURPLE CAP — MOST WICKETS
                </Text>
                {(leaders.purpleCap || []).length === 0 ? (
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>No IPL bowling stats yet.</Text>
                ) : (
                  leaders.purpleCap.map((b: any, idx: number) => (
                    <TouchableOpacity
                      key={b.playerId || idx}
                      onPress={() => router.push({ pathname: '/player-career', params: { id: String(b.playerId) } })}
                      style={[styles.leaderRow, { borderBottomColor: colors.border }]}
                    >
                      <Text style={{ color: '#A855F7', fontWeight: '900', width: 26 }}>#{idx + 1}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.leaderName, { color: colors.text }]} numberOfLines={1}>{b.name}</Text>
                        <Text style={{ color: colors.textMuted, fontSize: 10 }}>
                          {b.teamShortName} • {b.overs} Ov • Econ {b.economy} • Best {b.bestFigures}
                        </Text>
                      </View>
                      <Text style={{ color: colors.text, fontWeight: '900', fontSize: 14 }}>{b.wickets} W</Text>
                    </TouchableOpacity>
                  ))
                )}
              </Card>

              {/* Most Sixes & Best Strike Rate & MVPs */}
              {(leaders.mostSixes || []).length > 0 && (
                <Card style={{ padding: 0 }}>
                  <Text style={[styles.sectionHeader, { color: '#0EA5E9', borderBottomColor: colors.border }]}>
                    💥 MOST SIXES (MAXIMUMS)
                  </Text>
                  {leaders.mostSixes.map((b: any, idx: number) => (
                    <View key={b.playerId || idx} style={[styles.leaderRow, { borderBottomColor: colors.border }]}>
                      <Text style={{ color: '#0EA5E9', fontWeight: '900', width: 26 }}>#{idx + 1}</Text>
                      <Text style={[styles.leaderName, { color: colors.text }]} numberOfLines={1}>
                        {b.name} ({b.teamShortName})
                      </Text>
                      <Text style={{ color: colors.text, fontWeight: '900', fontSize: 13 }}>{b.sixes} Sixes</Text>
                    </View>
                  ))}
                </Card>
              )}

              {(leaders.mvps || []).length > 0 && (
                <Card style={{ padding: 0 }}>
                  <Text style={[styles.sectionHeader, { color: '#F59E0B', borderBottomColor: colors.border }]}>
                    ⭐ MOST VALUABLE PLAYERS (MVP)
                  </Text>
                  {leaders.mvps.map((m: any, idx: number) => (
                    <TouchableOpacity
                      key={m.playerId || idx}
                      onPress={() => router.push({ pathname: '/player-career', params: { id: String(m.playerId) } })}
                      style={[styles.leaderRow, { borderBottomColor: colors.border }]}
                    >
                      <Text style={{ color: '#F59E0B', fontWeight: '900', width: 26 }}>#{idx + 1}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.leaderName, { color: colors.text }]} numberOfLines={1}>
                          {m.name}
                        </Text>
                        {m.teamShortName ? (
                          <Text style={{ color: colors.textMuted, fontSize: 10 }}>{m.teamShortName}</Text>
                        ) : null}
                      </View>
                      <Text style={{ color: colors.text, fontWeight: '900', fontSize: 13 }}>{m.count}x MVP</Text>
                    </TouchableOpacity>
                  ))}
                </Card>
              )}
            </View>
          )}

          {/* TAB 6: CSK Head-to-Head vs All 9 IPL Teams */}
          {activeTab === 'h2h' && (
            <View>
              <Text style={[styles.helperHint, { color: colors.textMuted }]}>
                Chennai Super Kings (CSK) ka har IPL opponent ke khilaf record (tap for opponent stats):
              </Text>
              <Card style={{ padding: 0, overflow: 'hidden' }}>
                <View style={[styles.tableHeader, { borderBottomColor: colors.border }]}>
                  <Text style={[styles.hCell, { flex: 2.3, textAlign: 'left', color: colors.textMuted }]}>Opponent</Text>
                  <Text style={[styles.hCell, { color: colors.textMuted }]}>P</Text>
                  <Text style={[styles.hCell, { color: colors.textMuted }]}>W</Text>
                  <Text style={[styles.hCell, { color: colors.textMuted }]}>L</Text>
                  <Text style={[styles.hCell, { flex: 1.2, color: colors.textMuted }]}>Win%</Text>
                  <Text style={[styles.hCell, { flex: 1.1, color: colors.textMuted }]}>Best</Text>
                </View>

                {cskH2H.map((row: any, idx: number) => (
                  <TouchableOpacity
                    key={row.opponent?._id || idx}
                    onPress={() => openTeamPlayerStats(row.opponent)}
                    activeOpacity={0.75}
                  >
                    <View style={[styles.tableRow, { borderBottomColor: colors.border, borderBottomWidth: 1 }]}>
                      <View style={{ flex: 2.3, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <TeamLogo
                          teamName={row.opponent?.name}
                          shortName={row.opponent?.shortName}
                          teamId={row.opponent?.teamId}
                          logoUrl={row.opponent?.logo}
                          size={22}
                        />
                        <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                          {row.opponent?.shortName || row.opponent?.name}
                        </Text>
                      </View>
                      <Text style={[styles.rCell, { color: colors.text }]}>{row.played}</Text>
                      <Text style={[styles.rCell, { color: '#10B981', fontWeight: '800' }]}>{row.won}</Text>
                      <Text style={[styles.rCell, { color: '#EF4444', fontWeight: '700' }]}>{row.lost}</Text>
                      <Text style={[styles.rCell, { flex: 1.2, color: colors.primary, fontWeight: '800' }]}>
                        {row.winRate}%
                      </Text>
                      <Text style={[styles.rCell, { flex: 1.1, color: colors.textMuted }]}>
                        {row.cskHighest > 0 ? row.cskHighest : '-'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </Card>
            </View>
          )}
        </ScrollView>
      )}

      {/* Playoff Match Linking Modal */}
      <Modal
        visible={Boolean(stageModalSlot)}
        transparent
        animationType="slide"
        onRequestClose={() => setStageModalSlot(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 16,
              maxHeight: '72%',
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900' }}>
                Select Match for {stageModalSlot?.toUpperCase()}
              </Text>
              <TouchableOpacity onPress={() => setStageModalSlot(null)}>
                <Text style={{ color: colors.textMuted, fontSize: 18, fontWeight: '800' }}>✕</Text>
              </TouchableOpacity>
            </View>

            {isLinkingStage ? (
              <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 20 }} />
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                {iplMatches.length === 0 ? (
                  <Text style={{ color: colors.textMuted, textAlign: 'center', paddingVertical: 20 }}>
                    Koi IPL match available nahi hai. Pehle match scan/save karein.
                  </Text>
                ) : (
                  iplMatches.map((m) => {
                    const isAssignedHere = m.stage === stageModalSlot;
                    return (
                      <TouchableOpacity
                        key={m._id}
                        onPress={() => stageModalSlot && handleAssignMatchStage(m._id, stageModalSlot)}
                        style={{
                          padding: 12,
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: isAssignedHere ? colors.primary : colors.border,
                          backgroundColor: isAssignedHere ? colors.primary + '18' : colors.background,
                          marginBottom: 8,
                        }}
                      >
                        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }}>
                          {m.teamA?.shortName || m.teamA?.name} vs {m.teamB?.shortName || m.teamB?.name}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
                          {m.date ? new Date(m.date).toLocaleDateString(undefined, { dateStyle: 'medium' }) : ''} • {m.result || 'Completed'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerBtn: { padding: 6 },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  pdfBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: 16,
    borderWidth: 1,
  },
  scanBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  scanBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  filterStrip: { paddingVertical: 10, borderBottomWidth: 1 },
  filterPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { padding: 16 },
  heroCard: { padding: 14, marginBottom: 14 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroBadge: {
    fontSize: 10,
    fontWeight: '900',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  heroTitle: { fontSize: 17, fontWeight: '900', marginTop: 2 },
  heroStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  heroStatItem: { alignItems: 'center' },
  heroStatVal: { fontSize: 16, fontWeight: '900' },
  heroStatLbl: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  scrollTabItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 2.5,
    borderBottomColor: 'transparent',
  },
  tabLabel: { fontSize: 11.5, fontWeight: '800' },
  helperHint: { fontSize: 12, marginBottom: 4, fontWeight: '600' },
  listCard: { padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center' },
  itemTitle: { fontSize: 15, fontWeight: '800' },
  itemSub: { fontSize: 12, marginTop: 2 },
  playersPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14 },
  emptyCard: { padding: 24, alignItems: 'center' },
  ctaBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
  },
  hCell: { flex: 0.75, fontSize: 11, fontWeight: '800', textAlign: 'right' },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 10 },
  rCell: { flex: 0.75, fontSize: 12, textAlign: 'right' },
  scoreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  teamSide: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  matchTeamText: { fontSize: 14, fontWeight: '700', flex: 1 },
  scoreVal: { fontSize: 14, fontWeight: '800' },
  calcInput: {
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    textAlign: 'center',
    fontWeight: '800',
    fontSize: 13,
  },
  bracketCard: { padding: 14 },
  bracketTeams: { marginTop: 2 },
  bracketTeamRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bracketTeamName: { flex: 1, fontSize: 14, fontWeight: '800' },
  sectionHeader: { fontSize: 12, fontWeight: '900', padding: 14, borderBottomWidth: 1 },
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
  },
  leaderName: { flex: 1, fontSize: 14, fontWeight: '700' },
  emptyText: { fontSize: 13, padding: 16, textAlign: 'center' },
});
