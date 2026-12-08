import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../components/Theme';
import { HamburgerIcon } from '../../components/Icons';
import { useDrawerStore } from '../../store/drawerStore';
import Card from '../../components/Card';
import { ListSkeletonGroup } from '../../components/StateViews';
import {
  buildFantasyTeams,
  compareFantasyTeam,
  getFantasyPool,
} from '../../services/intelligenceService';
import { FantasyPoolPlayer, FantasyRole, FantasyTeamCombination } from '../../types/cricket';

export default function FantasyBuilderScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { openDrawer } = useDrawerStore();

  const [loading, setLoading] = useState(true);
  const [building, setBuilding] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pool, setPool] = useState<FantasyPoolPlayer[]>([]);
  const [roleFilter, setRoleFilter] = useState<'ALL' | FantasyRole>('ALL');
  const [budget, setBudget] = useState<number>(100);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [captainId, setCaptainId] = useState<string>('');
  const [viceCaptainId, setViceCaptainId] = useState<string>('');

  const [combinations, setCombinations] = useState<FantasyTeamCombination[]>([]);
  const [disclaimer, setDisclaimer] = useState(
    'Analytical fantasy squad builder using historical stats — zero real-money wagering.'
  );
  const [comparison, setComparison] = useState<any>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [poolData, buildData] = await Promise.all([
        getFantasyPool(),
        buildFantasyTeams({ budget: 100 }),
      ]);
      setPool(Array.isArray(poolData) ? poolData : []);
      if (buildData) {
        setCombinations(buildData.combinations || []);
        if (buildData.disclaimer) setDisclaimer(buildData.disclaimer);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load player pool.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const filteredPool = useMemo(() => {
    if (roleFilter === 'ALL') return pool;
    return pool.filter((p) => p.role === roleFilter);
  }, [pool, roleFilter]);

  const selectedCredits = useMemo(() => {
    const idSet = new Set(selectedIds);
    return pool
      .filter((p) => idSet.has(p.playerId))
      .reduce((s, p) => s + p.credits, 0);
  }, [pool, selectedIds]);

  const togglePlayer = (player: FantasyPoolPlayer) => {
    setSelectedIds((prev) => {
      if (prev.includes(player.playerId)) {
        const next = prev.filter((id) => id !== player.playerId);
        if (captainId === player.playerId) setCaptainId('');
        if (viceCaptainId === player.playerId) setViceCaptainId('');
        return next;
      }
      if (prev.length >= 11) return prev;
      if (selectedCredits + player.credits > budget) return prev;
      return [...prev, player.playerId];
    });
  };

  const applyCombination = (combo: FantasyTeamCombination) => {
    setSelectedIds(combo.players.map((p) => p.playerId));
    setCaptainId(combo.captain.playerId);
    setViceCaptainId(combo.viceCaptain.playerId);
  };

  const handleRebuild = async (newBudget: number) => {
    setBudget(newBudget);
    setBuilding(true);
    try {
      const res = await buildFantasyTeams({ budget: newBudget });
      if (res) setCombinations(res.combinations || []);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Failed to build combinations.');
    } finally {
      setBuilding(false);
    }
  };

  const handleCompareWithAi = async () => {
    if (selectedIds.length === 0) return;
    setComparing(true);
    setErrorMsg(null);
    try {
      const res = await compareFantasyTeam({
        playerIds: selectedIds,
        captainId: captainId || undefined,
        viceCaptainId: viceCaptainId || undefined,
        budget,
      });
      setComparison(res);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Team comparison failed.');
    } finally {
      setComparing(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.border, paddingTop: Math.max(insets.top, 14) },
        ]}
      >
        <TouchableOpacity onPress={openDrawer} style={{ padding: 4 }}>
          <HamburgerIcon color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>AI Fantasy Team Builder</Text>
          <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
            Budget XI Optimizer & Performance Comparison
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Card style={{ borderColor: colors.primary + '35' }}>
          <Text style={{ color: colors.textMuted, fontSize: 11 }}>{disclaimer}</Text>
        </Card>

        {loading ? (
          <ListSkeletonGroup count={3} />
        ) : (
          <>
            {/* Budget & Status Strip */}
            <Card>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={{ color: colors.text, fontSize: 14, fontWeight: '900' }}>
                    Your Playing XI: {selectedIds.length}/11
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                    Credits Used: {selectedCredits.toFixed(1)} / {budget} Cr
                  </Text>
                </View>
                <View style={styles.budgetRow}>
                  {[95, 100, 105].map((b) => (
                    <TouchableOpacity
                      key={b}
                      style={[
                        styles.budgetPill,
                        { backgroundColor: budget === b ? colors.primary : colors.surfaceLighter },
                      ]}
                      onPress={() => handleRebuild(b)}
                      disabled={building}
                    >
                      <Text style={{ color: budget === b ? '#000' : colors.text, fontSize: 11, fontWeight: '800' }}>
                        {b} Cr
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {selectedIds.length > 0 ? (
                <TouchableOpacity
                  style={[styles.compareBtn, { backgroundColor: colors.secondary }]}
                  onPress={handleCompareWithAi}
                  disabled={comparing}
                >
                  {comparing ? (
                    <ActivityIndicator size="small" color="#000" />
                  ) : (
                    <Text style={{ color: '#000', fontWeight: '900', fontSize: 12 }}>
                      Compare Selected XI vs AI Optimal XI
                    </Text>
                  )}
                </TouchableOpacity>
              ) : null}
            </Card>

            {comparison ? (
              <Card style={{ borderColor: colors.secondary + '60' }}>
                <Text style={[styles.sectionTitle, { color: colors.secondary }]}>Team Comparison Verdict</Text>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', marginTop: 4 }}>
                  {comparison.verdict}
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
                  Your XI Projected: {comparison.userTeam?.projectedTotalPoints} pts ({comparison.userTeam?.totalCredits} Cr) • AI XI Projected: {comparison.aiRecommended?.projectedTotalPoints ?? 0} pts
                </Text>
              </Card>
            ) : null}

            {/* AI Suggested Combinations */}
            {combinations.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>AI Recommended Combinations</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                  {combinations.map((combo) => (
                    <Card key={combo.strategy} style={{ width: 250, marginBottom: 0 }}>
                      <Text style={{ color: colors.primary, fontSize: 14, fontWeight: '900' }}>{combo.label}</Text>
                      <Text style={{ color: colors.text, fontSize: 18, fontWeight: '900', marginVertical: 4 }}>
                        {combo.projectedTotalPoints} pts
                      </Text>
                      <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                        {combo.totalCredits} Cr • C: {combo.captain.name} (2x) • VC: {combo.viceCaptain.name} (1.5x)
                      </Text>
                      <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>
                        WK {combo.roleBreakdown.WK} • BAT {combo.roleBreakdown.BAT} • AR {combo.roleBreakdown.AR} • BOWL {combo.roleBreakdown.BOWL}
                      </Text>
                      <TouchableOpacity
                        style={[styles.applyBtn, { backgroundColor: colors.accent }]}
                        onPress={() => applyCombination(combo)}
                      >
                        <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '900' }}>Load Combination</Text>
                      </TouchableOpacity>
                    </Card>
                  ))}
                </ScrollView>
              </View>
            ) : (
              <Card>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  At least 11 players with recorded stats are needed in MongoDB to auto-build full Playing XI combinations.
                </Text>
              </Card>
            )}

            {/* Role Filter */}
            <View style={styles.filterRow}>
              {(['ALL', 'WK', 'BAT', 'AR', 'BOWL'] as const).map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[
                    styles.filterPill,
                    { backgroundColor: roleFilter === r ? colors.primary : colors.surfaceLighter },
                  ]}
                  onPress={() => setRoleFilter(r)}
                >
                  <Text style={{ color: roleFilter === r ? '#000' : colors.text, fontSize: 11, fontWeight: '800' }}>{r}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {errorMsg ? (
              <Card style={{ borderColor: colors.error + '60' }}>
                <Text style={{ color: colors.error, fontSize: 12 }}>{errorMsg}</Text>
              </Card>
            ) : null}

            {/* Available Squad Pool */}
            {filteredPool.map((p) => {
              const isSelected = selectedIds.includes(p.playerId);
              const isCap = captainId === p.playerId;
              const isVc = viceCaptainId === p.playerId;
              return (
                <Card
                  key={p.playerId}
                  style={{
                    borderColor: isSelected ? colors.primary : colors.border,
                    backgroundColor: isSelected ? colors.primary + '10' : colors.surface,
                  }}
                >
                  <TouchableOpacity style={styles.rowBetween} onPress={() => togglePlayer(p)}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{p.name}</Text>
                        <View style={[styles.roleTag, { backgroundColor: colors.surfaceLighter }]}>
                          <Text style={{ color: colors.secondary, fontSize: 10, fontWeight: '800' }}>{p.role}</Text>
                        </View>
                      </View>
                      <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
                        {p.teamName} • Proj {p.projectedPoints} pts • {p.stats.runs}r / {p.stats.wickets}w
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ color: colors.gold, fontSize: 13, fontWeight: '900' }}>{p.credits} Cr</Text>
                      <Text style={{ color: isSelected ? colors.primary : colors.textMuted, fontSize: 11, fontWeight: '800' }}>
                        {isSelected ? '✓ SELECTED' : '+ ADD'}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {isSelected ? (
                    <View style={styles.cvcRow}>
                      <TouchableOpacity
                        style={[styles.cvcBtn, { backgroundColor: isCap ? colors.primary : colors.surfaceLighter }]}
                        onPress={() => {
                          setCaptainId(p.playerId);
                          if (viceCaptainId === p.playerId) setViceCaptainId('');
                        }}
                      >
                        <Text style={{ color: isCap ? '#000' : colors.text, fontSize: 10, fontWeight: '900' }}>
                          Captain (2x)
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.cvcBtn, { backgroundColor: isVc ? colors.secondary : colors.surfaceLighter }]}
                        onPress={() => {
                          setViceCaptainId(p.playerId);
                          if (captainId === p.playerId) setCaptainId('');
                        }}
                      >
                        <Text style={{ color: isVc ? '#000' : colors.text, fontSize: 10, fontWeight: '900' }}>
                          Vice-Captain (1.5x)
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </Card>
              );
            })}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, gap: 12 },
  headerTitle: { fontSize: 18, fontWeight: '900' },
  content: { padding: 16, paddingBottom: 40, gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '900' },
  budgetRow: { flexDirection: 'row', gap: 6 },
  budgetPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  compareBtn: { marginTop: 10, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  applyBtn: { marginTop: 10, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterPill: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  roleTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  cvcRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  cvcBtn: { flex: 1, paddingVertical: 6, borderRadius: 8, alignItems: 'center' },
});
