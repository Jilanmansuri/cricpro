import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useTheme } from '../Theme';
import Card from '../Card';
import { MomentumChart } from '../Charts';
import { ListSkeletonGroup } from '../StateViews';
import { MatchMomentumData } from '../../types/cricket';

interface Props {
  momentum: MatchMomentumData | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export const MatchMomentumView: React.FC<Props> = React.memo(({
  momentum,
  loading,
  error,
  onRetry,
}) => {
  const { colors } = useTheme();
  const [chartMode, setChartMode] = useState<'cumulative' | 'perOver'>('cumulative');

  if (loading) {
    return (
      <View style={{ padding: 8 }}>
        <ListSkeletonGroup count={3} />
      </View>
    );
  }

  if (error) {
    return (
      <Card style={{ borderColor: colors.error + '44' }}>
        <Text style={[styles.title, { color: colors.error }]}>Momentum Unavailable</Text>
        <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 10 }}>{error}</Text>
        {onRetry ? (
          <TouchableOpacity
            style={[styles.pillBtn, { backgroundColor: colors.primary }]}
            onPress={onRetry}
          >
            <Text style={{ color: '#000', fontWeight: '800', fontSize: 12 }}>Retry</Text>
          </TouchableOpacity>
        ) : null}
      </Card>
    );
  }

  if (!momentum) return null;

  return (
    <View style={styles.container}>
      {/* Data source & live status disclosure */}
      <Card style={{ borderColor: colors.primary + '35' }}>
        <View style={styles.rowBetween}>
          <Text style={[styles.title, { color: colors.text }]}>Match Momentum Intelligence</Text>
          <View
            style={[
              styles.badge,
              {
                backgroundColor: momentum.liveUpdateAvailable
                  ? colors.error + '22'
                  : colors.surfaceLighter,
              },
            ]}
          >
            <Text
              style={{
                color: momentum.liveUpdateAvailable ? colors.error : colors.textMuted,
                fontSize: 10,
                fontWeight: '800',
              }}
            >
              {momentum.liveUpdateAvailable
                ? 'LIVE FEED'
                : momentum.dataMode === 'recorded_overs'
                  ? 'RECORDED OVERS'
                  : 'SCORECARD DERIVED'}
            </Text>
          </View>
        </View>
        <Text style={{ color: colors.textMuted, fontSize: 11, lineHeight: 16 }}>
          {momentum.modeNotice}
        </Text>
      </Card>

      {/* Run Rate & Projection KPI Strip */}
      <Card>
        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiVal, { color: colors.primary }]}>{momentum.teamA.runRate}</Text>
            <Text style={[styles.kpiLbl, { color: colors.textMuted }]}>{momentum.teamA.name} RR</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiVal, { color: colors.secondary }]}>{momentum.teamB.runRate}</Text>
            <Text style={[styles.kpiLbl, { color: colors.textMuted }]}>{momentum.teamB.name} RR</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiVal, { color: colors.gold }]}>{momentum.projectedScore.atCurrentRunRate}</Text>
            <Text style={[styles.kpiLbl, { color: colors.textMuted }]}>Projected Total</Text>
          </View>
        </View>
        {momentum.projectedScore.requiredRunRate !== null ? (
          <View style={[styles.rrrBar, { backgroundColor: colors.surfaceLighter }]}>
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800' }}>
              Required Run Rate: {momentum.projectedScore.requiredRunRate}
            </Text>
          </View>
        ) : null}
      </Card>

      {/* Chart Mode Switch */}
      <View style={styles.toggleRow}>
        <TouchableOpacity
          style={[
            styles.toggleBtn,
            {
              backgroundColor: chartMode === 'cumulative' ? colors.primary : colors.surfaceLighter,
            },
          ]}
          onPress={() => setChartMode('cumulative')}
        >
          <Text style={{ color: chartMode === 'cumulative' ? '#000' : colors.text, fontSize: 12, fontWeight: '800' }}>
            Run Worm & Wickets
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.toggleBtn,
            {
              backgroundColor: chartMode === 'perOver' ? colors.primary : colors.surfaceLighter,
            },
          ]}
          onPress={() => setChartMode('perOver')}
        >
          <Text style={{ color: chartMode === 'perOver' ? '#000' : colors.text, fontSize: 12, fontWeight: '800' }}>
            Runs Per Over
          </Text>
        </TouchableOpacity>
      </View>

      <MomentumChart
        title={chartMode === 'cumulative' ? 'Cumulative Score Progression' : 'Over-by-Over Runs Breakdown'}
        teamAName={momentum.teamA.name}
        teamBName={momentum.teamB.name}
        points={momentum.overProgression}
        mode={chartMode}
      />

      {/* Turning Points */}
      {momentum.turningPoints.length > 0 ? (
        <Card>
          <Text style={[styles.title, { color: colors.text, marginBottom: 8 }]}>Key Turning Points</Text>
          <View style={{ gap: 8 }}>
            {momentum.turningPoints.map((tp, idx) => (
              <View
                key={`${tp.over}_${idx}`}
                style={[styles.tpCard, { backgroundColor: colors.surfaceLighter, borderColor: colors.border }]}
              >
                <View style={styles.rowBetween}>
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '900' }}>
                    {tp.headline}
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '700' }}>
                    Impact {tp.impactScore}
                  </Text>
                </View>
                <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 3 }}>{tp.description}</Text>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {/* Match Spells & Highlights + Summary */}
      <Card>
        <Text style={[styles.title, { color: colors.text, marginBottom: 8 }]}>Standout Spells & Summary</Text>
        <View style={{ gap: 6, marginBottom: 10 }}>
          <Text style={{ color: colors.text, fontSize: 12 }}>
            <Text style={{ fontWeight: '800', color: colors.primary }}>Top Batting: </Text>
            {momentum.highlights.bestBattingOverOrSpell}
          </Text>
          <Text style={{ color: colors.text, fontSize: 12 }}>
            <Text style={{ fontWeight: '800', color: colors.secondary }}>Best Bowling: </Text>
            {momentum.highlights.mostEconomicalSpell}
          </Text>
          <Text style={{ color: colors.text, fontSize: 12 }}>
            <Text style={{ fontWeight: '800', color: colors.warning }}>Most Expensive: </Text>
            {momentum.highlights.mostExpensiveSpellOrOver}
          </Text>
        </View>
        <View style={[styles.summaryBox, { backgroundColor: colors.surfaceLighter }]}>
          <Text style={{ color: colors.text, fontSize: 12, lineHeight: 18 }}>{momentum.summary}</Text>
        </View>
      </Card>
    </View>
  );
});

MatchMomentumView.displayName = 'MatchMomentumView';

const styles = StyleSheet.create({
  container: { gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  title: { fontSize: 15, fontWeight: '900' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  kpiRow: { flexDirection: 'row', justifyContent: 'space-between' },
  kpiBox: { flex: 1, alignItems: 'center' },
  kpiVal: { fontSize: 18, fontWeight: '900' },
  kpiLbl: { fontSize: 10, fontWeight: '700', marginTop: 2, textAlign: 'center' },
  rrrBar: { marginTop: 10, padding: 8, borderRadius: 8, alignItems: 'center' },
  toggleRow: { flexDirection: 'row', gap: 8 },
  toggleBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  tpCard: { padding: 10, borderRadius: 10, borderWidth: 1 },
  summaryBox: { padding: 10, borderRadius: 10 },
  pillBtn: { alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
});

export default MatchMomentumView;
