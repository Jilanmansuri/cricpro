import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../components/Theme';
import { HamburgerIcon } from '../../components/Icons';
import { useDrawerStore } from '../../store/drawerStore';
import Card from '../../components/Card';
import { runWhatIfSimulation } from '../../services/intelligenceService';
import api from '../../services/api';
import { ScenarioInputPayload, SimulationOutcome } from '../../types/cricket';

const PRESETS: Array<{ key: ScenarioInputPayload['preset']; label: string; desc: string }> = [
  { key: 'chase', label: 'Final-Over Chase', desc: 'Target runs in N overs' },
  { key: 'batter_balls', label: 'Batter N Balls', desc: 'Expected runs in N balls' },
  { key: 'bowler_over', label: 'Death Over Bowler', desc: 'Bowler defending target' },
  { key: 'collapse', label: 'Early Wickets Lost', desc: 'Recovery after early wickets' },
];

export default function WhatIfSimulatorScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { openDrawer } = useDrawerStore();

  const [players, setPlayers] = useState<any[]>([]);
  const [preset, setPreset] = useState<ScenarioInputPayload['preset']>('chase');
  const [format, setFormat] = useState<'T20' | 'ODI'>('T20');
  const [targetRuns, setTargetRuns] = useState('30');
  const [oversRemaining, setOversRemaining] = useState('2');
  const [ballsToFace, setBallsToFace] = useState('20');
  const [wicketsLost, setWicketsLost] = useState('2');
  const [batterId, setBatterId] = useState('');
  const [bowlerId, setBowlerId] = useState('');
  const [compareBowlerId, setCompareBowlerId] = useState('');

  const [simulating, setSimulating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    disclaimer: string;
    primary: SimulationOutcome;
    comparison?: SimulationOutcome;
  } | null>(null);

  const loadPlayers = useCallback(async () => {
    try {
      const res = await api.get('/players?limit=80');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setPlayers(res.data.data);
      }
    } catch {
      // Simulation can still run against format baseline even without player filter
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadPlayers();
    });
    return () => {
      active = false;
    };
  }, [loadPlayers]);

  const handleSimulate = async () => {
    setSimulating(true);
    setErrorMsg(null);
    try {
      const base: ScenarioInputPayload = {
        label: 'Primary Scenario',
        preset,
        format,
        targetRuns: Number(targetRuns) || undefined,
        oversRemaining: Number(oversRemaining) || 2,
        ballsToFace: Number(ballsToFace) || 20,
        wicketsLost: Number(wicketsLost) || 0,
        batterId: batterId || undefined,
        bowlerId: bowlerId || undefined,
      };

      const comp: ScenarioInputPayload | undefined = compareBowlerId
        ? {
            ...base,
            label: 'Alternative Bowler Comparison',
            bowlerId: compareBowlerId,
          }
        : undefined;

      const data = await runWhatIfSimulation({ primary: base, comparison: comp });
      setResult(data);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to run scenario simulation.');
    } finally {
      setSimulating(false);
    }
  };

  const renderOutcomeCard = (outcome: SimulationOutcome, accent: string) => (
    <Card key={outcome.label} style={{ borderColor: accent + '55' }}>
      <View style={styles.rowBetween}>
        <Text style={{ color: accent, fontSize: 15, fontWeight: '900' }}>{outcome.label}</Text>
        <View style={[styles.hypBadge, { backgroundColor: colors.warning + '22' }]}>
          <Text style={{ color: colors.warning, fontSize: 10, fontWeight: '900' }}>HYPOTHETICAL</Text>
        </View>
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricBox}>
          <Text style={[styles.metricBig, { color: colors.text }]}>
            {outcome.projectedRunsAdded.p10} – {outcome.projectedRunsAdded.p90}
          </Text>
          <Text style={[styles.metricSub, { color: colors.textMuted }]}>Runs Range (P10-P90)</Text>
        </View>
        <View style={styles.metricBox}>
          <Text style={[styles.metricBig, { color: accent }]}>{outcome.projectedRunsAdded.median}</Text>
          <Text style={[styles.metricSub, { color: colors.textMuted }]}>Median Runs</Text>
        </View>
        {outcome.successProbabilityPct !== null ? (
          <View style={styles.metricBox}>
            <Text style={[styles.metricBig, { color: colors.gold }]}>{outcome.successProbabilityPct}%</Text>
            <Text style={[styles.metricSub, { color: colors.textMuted }]}>Target Prob</Text>
          </View>
        ) : null}
      </View>

      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 6 }}>
        {outcome.requiredRunRate !== null ? `Required Run Rate: ${outcome.requiredRunRate} RPO • ` : ''}
        Calibrated Rate: {outcome.historicalBasis.baselineRunRateUsed} RPO • Wicket Fall Risk: {outcome.wicketRiskPct}%
      </Text>

      {outcome.historicalBasis.batter ? (
        <Text style={{ color: colors.text, fontSize: 11, marginTop: 4 }}>
          Batter Basis: {outcome.historicalBasis.batter.name} (SR {outcome.historicalBasis.batter.strikeRate}, {outcome.historicalBasis.batter.innings} inns)
        </Text>
      ) : null}
      {outcome.historicalBasis.bowler ? (
        <Text style={{ color: colors.text, fontSize: 11, marginTop: 2 }}>
          Bowler Basis: {outcome.historicalBasis.bowler.name} (Econ {outcome.historicalBasis.bowler.economy}, {outcome.historicalBasis.bowler.innings} spells)
        </Text>
      ) : null}

      {outcome.historicalComparables.length > 0 ? (
        <View style={[styles.compBox, { backgroundColor: colors.surfaceLighter }]}>
          <Text style={{ color: colors.text, fontSize: 11, fontWeight: '800', marginBottom: 4 }}>
            Similar Historical Performances in CricPro
          </Text>
          {outcome.historicalComparables.map((c, idx) => (
            <Text key={idx} style={{ color: colors.textMuted, fontSize: 11 }}>
              • {c.playerName}: {c.performance} ({c.matchContext})
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );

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
          <Text style={[styles.headerTitle, { color: colors.text }]}>What-If Match Simulator</Text>
          <Text style={{ color: colors.warning, fontSize: 11, fontWeight: '700' }}>
            Hypothetical Monte Carlo Scenario Explorer
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Preset Selector */}
        <Card>
          <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 8 }]}>Scenario Type</Text>
          <View style={styles.presetGrid}>
            {PRESETS.map((p) => (
              <TouchableOpacity
                key={p.key}
                style={[
                  styles.presetBtn,
                  {
                    backgroundColor: preset === p.key ? colors.primary : colors.surfaceLighter,
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => setPreset(p.key)}
              >
                <Text style={{ color: preset === p.key ? '#000' : colors.text, fontSize: 12, fontWeight: '900' }}>
                  {p.label}
                </Text>
                <Text style={{ color: preset === p.key ? '#111' : colors.textMuted, fontSize: 10 }}>
                  {p.desc}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.inputRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.textMuted }]}>TARGET RUNS</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surfaceLighter, color: colors.text, borderColor: colors.border }]}
                value={targetRuns}
                onChangeText={setTargetRuns}
                keyboardType="numeric"
              />
            </View>
            {preset === 'batter_balls' ? (
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.textMuted }]}>BALLS TO FACE</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.surfaceLighter, color: colors.text, borderColor: colors.border }]}
                  value={ballsToFace}
                  onChangeText={setBallsToFace}
                  keyboardType="numeric"
                />
              </View>
            ) : (
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.textMuted }]}>OVERS LEFT</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.surfaceLighter, color: colors.text, borderColor: colors.border }]}
                  value={oversRemaining}
                  onChangeText={setOversRemaining}
                  keyboardType="numeric"
                />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.textMuted }]}>WKTS LOST</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surfaceLighter, color: colors.text, borderColor: colors.border }]}
                value={wicketsLost}
                onChangeText={setWicketsLost}
                keyboardType="numeric"
              />
            </View>
          </View>

          <Text style={[styles.label, { color: colors.textMuted, marginTop: 10 }]}>FORMAT</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['T20', 'ODI'] as const).map((fmt) => (
              <TouchableOpacity
                key={fmt}
                style={[
                  styles.smallPill,
                  { backgroundColor: format === fmt ? colors.primary : colors.surfaceLighter, borderColor: colors.border },
                ]}
                onPress={() => setFormat(fmt)}
              >
                <Text style={{ color: format === fmt ? '#000' : colors.text, fontSize: 12, fontWeight: '800' }}>{fmt}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {players.length > 0 ? (
            <>
              <Text style={[styles.label, { color: colors.textMuted, marginTop: 10 }]}>BATTER (OPTIONAL)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                <TouchableOpacity
                  style={[styles.smallPill, { backgroundColor: !batterId ? colors.accent : colors.surfaceLighter, borderColor: colors.border }]}
                  onPress={() => setBatterId('')}
                >
                  <Text style={{ color: !batterId ? colors.primary : colors.textMuted, fontSize: 11, fontWeight: '700' }}>Team Avg</Text>
                </TouchableOpacity>
                {players.slice(0, 20).map((p) => (
                  <TouchableOpacity
                    key={`bat_${p._id}`}
                    style={[styles.smallPill, { backgroundColor: batterId === p._id ? colors.accent : colors.surfaceLighter, borderColor: colors.border }]}
                    onPress={() => setBatterId(p._id)}
                  >
                    <Text style={{ color: batterId === p._id ? colors.primary : colors.text, fontSize: 11, fontWeight: '700' }}>{p.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={[styles.label, { color: colors.textMuted, marginTop: 10 }]}>BOWLER (OPTIONAL)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                <TouchableOpacity
                  style={[styles.smallPill, { backgroundColor: !bowlerId ? colors.accent : colors.surfaceLighter, borderColor: colors.border }]}
                  onPress={() => setBowlerId('')}
                >
                  <Text style={{ color: !bowlerId ? colors.primary : colors.textMuted, fontSize: 11, fontWeight: '700' }}>Baseline</Text>
                </TouchableOpacity>
                {players.slice(0, 20).map((p) => (
                  <TouchableOpacity
                    key={`bw_${p._id}`}
                    style={[styles.smallPill, { backgroundColor: bowlerId === p._id ? colors.secondary : colors.surfaceLighter, borderColor: colors.border }]}
                    onPress={() => setBowlerId(p._id)}
                  >
                    <Text style={{ color: bowlerId === p._id ? '#000' : colors.text, fontSize: 11, fontWeight: '700' }}>{p.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={[styles.label, { color: colors.textMuted, marginTop: 10 }]}>COMPARE AGAINST BOWLER B (OPTIONAL)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                <TouchableOpacity
                  style={[styles.smallPill, { backgroundColor: !compareBowlerId ? colors.accent : colors.surfaceLighter, borderColor: colors.border }]}
                  onPress={() => setCompareBowlerId('')}
                >
                  <Text style={{ color: !compareBowlerId ? colors.primary : colors.textMuted, fontSize: 11, fontWeight: '700' }}>None</Text>
                </TouchableOpacity>
                {players.slice(0, 20).map((p) => (
                  <TouchableOpacity
                    key={`bw2_${p._id}`}
                    style={[styles.smallPill, { backgroundColor: compareBowlerId === p._id ? colors.gold : colors.surfaceLighter, borderColor: colors.border }]}
                    onPress={() => setCompareBowlerId(p._id)}
                  >
                    <Text style={{ color: compareBowlerId === p._id ? '#000' : colors.text, fontSize: 11, fontWeight: '700' }}>{p.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>
          ) : null}

          <TouchableOpacity
            style={[styles.runBtn, { backgroundColor: colors.primary }]}
            onPress={handleSimulate}
            disabled={simulating}
          >
            {simulating ? (
              <ActivityIndicator size="small" color="#000" />
            ) : (
              <Text style={{ color: '#000', fontWeight: '900', fontSize: 14 }}>Run 1,000-Trial Simulation</Text>
            )}
          </TouchableOpacity>
        </Card>

        {errorMsg ? (
          <Card style={{ borderColor: colors.error + '60' }}>
            <Text style={{ color: colors.error, fontSize: 12 }}>{errorMsg}</Text>
          </Card>
        ) : null}

        {result ? (
          <>
            <Card style={{ borderColor: colors.warning + '50' }}>
              <Text style={{ color: colors.warning, fontSize: 11, fontWeight: '900' }}>SIMULATION DISCLAIMER</Text>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>{result.disclaimer}</Text>
            </Card>
            {renderOutcomeCard(result.primary, colors.primary)}
            {result.comparison ? renderOutcomeCard(result.comparison, colors.gold) : null}
          </>
        ) : null}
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
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  presetBtn: { width: '48%', padding: 10, borderRadius: 10, borderWidth: 1 },
  inputRow: { flexDirection: 'row', gap: 8 },
  label: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, marginBottom: 4 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, fontWeight: '800' },
  smallPill: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1 },
  runBtn: { marginTop: 14, paddingVertical: 13, borderRadius: 12, alignItems: 'center' },
  hypBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  metricsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  metricBox: { flex: 1, alignItems: 'center' },
  metricBig: { fontSize: 18, fontWeight: '900' },
  metricSub: { fontSize: 10, fontWeight: '700', marginTop: 2 },
  compBox: { marginTop: 10, padding: 10, borderRadius: 10, gap: 2 },
});
