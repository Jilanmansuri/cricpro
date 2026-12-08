import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useTheme } from '../Theme';
import Card from '../Card';
import { RadarChart, LineChart } from '../Charts';
import { ListSkeletonGroup } from '../StateViews';
import { PlayerDnaData } from '../../types/cricket';

interface Props {
  dna: PlayerDnaData | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectSimilarPlayer?: (playerId: string) => void;
}

export const PlayerDnaCard: React.FC<Props> = React.memo(({
  dna,
  loading,
  error,
  onRetry,
  onSelectSimilarPlayer,
}) => {
  const { colors } = useTheme();

  if (loading) {
    return (
      <View style={styles.section}>
        <Text style={[styles.heading, { color: colors.primary }]}>Player DNA Intelligence</Text>
        <ListSkeletonGroup count={2} />
      </View>
    );
  }

  if (error) {
    return (
      <Card style={{ borderColor: colors.error + '44' }}>
        <Text style={[styles.subheading, { color: colors.error }]}>Unable to load Player DNA</Text>
        <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 10 }}>{error}</Text>
        {onRetry ? (
          <TouchableOpacity
            style={[styles.retryBtn, { backgroundColor: colors.primary }]}
            onPress={onRetry}
          >
            <Text style={{ color: '#000', fontWeight: '800', fontSize: 12 }}>Retry Analysis</Text>
          </TouchableOpacity>
        ) : null}
      </Card>
    );
  }

  if (!dna) return null;

  const trendData = dna.trends.points.map((pt) => ({
    date: pt.label,
    value: dna.player.inferredRole === 'BOWL' ? pt.wickets * 20 : pt.runs,
  }));

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: colors.primary }]}>Player DNA Analysis</Text>
        <View style={[styles.badge, { backgroundColor: colors.accent }]}>
          <Text style={[styles.badgeText, { color: colors.primary }]}>
            {dna.player.inferredRole}{dna.player.roleIsInferred ? ' (Inferred)' : ''}
          </Text>
        </View>
      </View>

      {/* Consistency & Playing Style Summary */}
      <Card style={{ borderColor: colors.primary + '35' }}>
        <View style={styles.topMetricsRow}>
          <View style={styles.metricBox}>
            <Text style={[styles.metricBig, { color: colors.primary }]}>{dna.consistencyScore}</Text>
            <Text style={[styles.metricLabel, { color: colors.textMuted }]}>Consistency / 100</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={[styles.metricBig, { color: colors.secondary }]}>{dna.battingDna.boundaryPercentage}%</Text>
            <Text style={[styles.metricLabel, { color: colors.textMuted }]}>Boundary Share</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={[styles.metricBig, { color: colors.gold }]}>{dna.trends.direction}</Text>
            <Text style={[styles.metricLabel, { color: colors.textMuted }]}>Recent Form</Text>
          </View>
        </View>

        <View style={[styles.styleBox, { backgroundColor: colors.surfaceLighter }]}>
          <Text style={[styles.styleTitle, { color: colors.text }]}>
            Style: {dna.profile.playingStyle}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
            Based on {dna.sampleSize.matches} matches ({dna.sampleSize.battingInnings} bat inns, {dna.sampleSize.bowlingInnings} bowl spells) in {dna.format}
          </Text>
        </View>
      </Card>

      {/* DNA Radar */}
      <RadarChart
        title="Multi-Dimensional Skill Radar (0-100)"
        dimensions={dna.radarDimensions}
      />

      {/* Verified Batting & Bowling Splits */}
      <Card>
        <Text style={[styles.subheading, { color: colors.text }]}>Verified Statistical DNA</Text>
        <View style={styles.gridRow}>
          <View style={styles.gridCell}>
            <Text style={[styles.cellVal, { color: colors.primary }]}>{dna.battingDna.average}</Text>
            <Text style={[styles.cellLab, { color: colors.textMuted }]}>Bat Avg</Text>
          </View>
          <View style={styles.gridCell}>
            <Text style={[styles.cellVal, { color: colors.primary }]}>{dna.battingDna.strikeRate}</Text>
            <Text style={[styles.cellLab, { color: colors.textMuted }]}>Bat SR</Text>
          </View>
          <View style={styles.gridCell}>
            <Text style={[styles.cellVal, { color: colors.secondary }]}>{dna.bowlingDna.economyRate}</Text>
            <Text style={[styles.cellLab, { color: colors.textMuted }]}>Economy</Text>
          </View>
          <View style={styles.gridCell}>
            <Text style={[styles.cellVal, { color: colors.secondary }]}>{dna.bowlingDna.wicketsPerMatch}</Text>
            <Text style={[styles.cellLab, { color: colors.textMuted }]}>Wkts/Match</Text>
          </View>
        </View>

        <View style={[styles.noticeBox, { backgroundColor: colors.surfaceLighter, borderColor: colors.border }]}>
          <Text style={[styles.noticeTitle, { color: colors.text }]}>Telemetry & Split Availability</Text>
          {dna.dataAvailability.map((note, idx) => (
            <Text key={idx} style={{ color: colors.textMuted, fontSize: 11, lineHeight: 16 }}>
              • {note}
            </Text>
          ))}
        </View>
      </Card>

      {/* Strengths, Weaknesses & Recommendations */}
      <Card>
        <Text style={[styles.subheading, { color: colors.primary }]}>Strengths & Watch Areas</Text>
        {dna.profile.strengths.map((item, idx) => (
          <View key={`str_${idx}`} style={styles.bulletRow}>
            <Text style={{ color: colors.primary, fontWeight: '900' }}>✓</Text>
            <Text style={{ color: colors.text, fontSize: 12, flex: 1 }}>
              {item.text} {item.isInferred ? '(Inferred)' : '(Verified)'}
            </Text>
          </View>
        ))}
        {dna.profile.weaknesses.map((item, idx) => (
          <View key={`wk_${idx}`} style={styles.bulletRow}>
            <Text style={{ color: colors.warning, fontWeight: '900' }}>!</Text>
            <Text style={{ color: colors.text, fontSize: 12, flex: 1 }}>
              {item.text} {item.isInferred ? '(Inferred)' : '(Verified)'}
            </Text>
          </View>
        ))}
        {dna.profile.recommendations.length > 0 ? (
          <View style={{ marginTop: 6 }}>
            {dna.profile.recommendations.map((rec, idx) => (
              <Text key={`rec_${idx}`} style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
                → {rec}
              </Text>
            ))}
          </View>
        ) : null}
      </Card>

      {/* Trend Line */}
      {trendData.length > 1 ? (
        <LineChart
          title={dna.player.inferredRole === 'BOWL' ? 'Recent Bowling Impact Trend' : 'Recent Scoring Trend (Runs)'}
          data={trendData}
          colorType="secondary"
        />
      ) : null}

      {/* Similar Players */}
      {dna.similarPlayers.length > 0 ? (
        <Card>
          <Text style={[styles.subheading, { color: colors.text }]}>Statistically Similar Players</Text>
          <View style={{ gap: 8 }}>
            {dna.similarPlayers.map((sim) => (
              <TouchableOpacity
                key={sim.playerId}
                style={[styles.simRow, { backgroundColor: colors.surfaceLighter, borderColor: colors.border }]}
                onPress={() => onSelectSimilarPlayer?.(sim.playerId)}
                disabled={!onSelectSimilarPlayer}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>{sim.name}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                    Avg {sim.average} • SR {sim.strikeRate} • {sim.wickets} wkts (Econ {sim.economy})
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: colors.accent }]}>
                  <Text style={[styles.badgeText, { color: colors.primary }]}>{sim.similarityPct}% Match</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </Card>
      ) : null}
    </View>
  );
});

PlayerDnaCard.displayName = 'PlayerDnaCard';

const styles = StyleSheet.create({
  section: { marginTop: 12, gap: 8 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  heading: { fontSize: 17, fontWeight: '900', letterSpacing: 0.3 },
  subheading: { fontSize: 14, fontWeight: '800', marginBottom: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  topMetricsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  metricBox: { flex: 1, alignItems: 'center' },
  metricBig: { fontSize: 19, fontWeight: '900' },
  metricLabel: { fontSize: 10, fontWeight: '700', marginTop: 2 },
  styleBox: { padding: 10, borderRadius: 10 },
  styleTitle: { fontSize: 12, fontWeight: '800' },
  gridRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  gridCell: { flex: 1, alignItems: 'center' },
  cellVal: { fontSize: 16, fontWeight: '900' },
  cellLab: { fontSize: 10, fontWeight: '700', marginTop: 2 },
  noticeBox: { padding: 10, borderRadius: 10, borderWidth: 1, gap: 3 },
  noticeTitle: { fontSize: 11, fontWeight: '800', marginBottom: 2 },
  bulletRow: { flexDirection: 'row', gap: 6, marginBottom: 5, alignItems: 'flex-start' },
  simRow: { flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 10, borderWidth: 1 },
  retryBtn: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
});

export default PlayerDnaCard;
