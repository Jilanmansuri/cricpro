import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../components/Theme';
import { HamburgerIcon } from '../../components/Icons';
import { useDrawerStore } from '../../store/drawerStore';
import Card from '../../components/Card';
import { ListSkeletonGroup } from '../../components/StateViews';
import {
  getPredictorStatus,
  predictMatch,
  trainPredictorModel,
} from '../../services/intelligenceService';
import api from '../../services/api';
import { MatchPredictionData } from '../../types/cricket';

export default function AiPredictorScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { openDrawer } = useDrawerStore();
  const params = useLocalSearchParams<{ teamAId?: string; teamBId?: string }>();

  const [loadingInit, setLoadingInit] = useState(true);
  const [predicting, setPredicting] = useState(false);
  const [training, setTraining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [teams, setTeams] = useState<any[]>([]);
  const [venues, setVenues] = useState<any[]>([]);
  const [statusInfo, setStatusInfo] = useState<any>(null);

  const [teamAId, setTeamAId] = useState('');
  const [teamBId, setTeamBId] = useState('');
  const [venueId, setVenueId] = useState('');
  const [format, setFormat] = useState<'T20' | 'ODI'>('T20');
  const [tossWinnerId, setTossWinnerId] = useState('');
  const [pitchType, setPitchType] = useState<'balanced' | 'batting' | 'bowling_pace' | 'bowling_spin'>('balanced');

  const [prediction, setPrediction] = useState<MatchPredictionData | null>(null);

  const loadSetup = useCallback(async () => {
    setLoadingInit(true);
    setErrorMsg(null);
    try {
      const [teamsRes, venuesRes, predStatus] = await Promise.all([
        api.get('/teams?limit=50'),
        api.get('/venues').catch(() => ({ data: { data: [] } })),
        getPredictorStatus().catch(() => null),
      ]);

      const teamList = Array.isArray(teamsRes.data?.data) ? teamsRes.data.data : [];
      setTeams(teamList);
      setVenues(Array.isArray(venuesRes.data?.data) ? venuesRes.data.data : []);
      setStatusInfo(predStatus);

      const paramA = typeof params.teamAId === 'string' ? params.teamAId : '';
      const paramB = typeof params.teamBId === 'string' ? params.teamBId : '';

      if (paramA && teamList.some((t: any) => t._id === paramA)) {
        setTeamAId(paramA);
      } else if (teamList[0]?._id) {
        setTeamAId(teamList[0]._id);
      }

      if (paramB && teamList.some((t: any) => t._id === paramB)) {
        setTeamBId(paramB);
      } else if (teamList[1]?._id) {
        setTeamBId(teamList[1]._id);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load teams and predictor metadata.');
    } finally {
      setLoadingInit(false);
    }
  }, [params.teamAId, params.teamBId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadSetup();
    });
    return () => {
      active = false;
    };
  }, [loadSetup]);

  const handleTrain = async () => {
    setTraining(true);
    setErrorMsg(null);
    try {
      const meta = await trainPredictorModel();
      const updated = await getPredictorStatus().catch(() => null);
      setStatusInfo(updated);
      if (meta && !meta.sufficientData && meta.reason) {
        setErrorMsg(meta.reason);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Model training request failed.');
    } finally {
      setTraining(false);
    }
  };

  const handlePredict = async () => {
    if (!teamAId || !teamBId || teamAId === teamBId) {
      setErrorMsg('Please select two different teams to run ML match prediction.');
      return;
    }
    setPredicting(true);
    setErrorMsg(null);
    try {
      const res = await predictMatch({
        teamAId,
        teamBId,
        venueId: venueId || undefined,
        format,
        overs: format === 'ODI' ? 50 : 20,
        tossWinnerId: tossWinnerId || undefined,
        pitchType,
      });
      setPrediction(res);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Prediction request failed.');
    } finally {
      setPredicting(false);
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
          <Text style={[styles.headerTitle, { color: colors.text }]}>AI Match Prediction Engine</Text>
          <Text style={{ color: colors.secondary, fontSize: 11, fontWeight: '700' }}>
            Scikit-Learn Pre-Match Probability & Score Projection
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {loadingInit ? (
          <ListSkeletonGroup count={3} />
        ) : (
          <>
            {/* Model Status & Historical Data Readiness */}
            <Card style={{ borderColor: colors.border }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>ML Model Readiness</Text>
                <TouchableOpacity
                  style={[styles.smallBtn, { backgroundColor: colors.surfaceLighter, borderColor: colors.border }]}
                  onPress={handleTrain}
                  disabled={training}
                >
                  <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>
                    {training ? 'Evaluating...' : 'Retrain / Evaluate'}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
                Historical MongoDB Matches: {statusInfo?.availableHistoricalMatches ?? 0} (Minimum required for ML: {statusInfo?.minRequiredSamples ?? 15})
              </Text>
              {statusInfo?.modelMetadata?.metrics ? (
                <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700', marginTop: 4 }}>
                  CV Accuracy {(statusInfo.modelMetadata.metrics.accuracy * 100).toFixed(1)}% • ROC-AUC {statusInfo.modelMetadata.metrics.rocAuc} • Brier {statusInfo.modelMetadata.metrics.brierScore}
                </Text>
              ) : null}
            </Card>

            {/* Team A & Team B Selectors */}
            <Card>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Matchup Configuration</Text>

              <Text style={[styles.label, { color: colors.textMuted }]}>TEAM A</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillStrip}>
                {teams.map((t) => (
                  <TouchableOpacity
                    key={`a_${t._id}`}
                    style={[
                      styles.selectPill,
                      {
                        backgroundColor: teamAId === t._id ? colors.primary : colors.surfaceLighter,
                        borderColor: colors.border,
                      },
                    ]}
                    onPress={() => setTeamAId(t._id)}
                  >
                    <Text style={{ color: teamAId === t._id ? '#000' : colors.text, fontSize: 12, fontWeight: '800' }}>
                      {t.shortName || t.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={[styles.label, { color: colors.textMuted, marginTop: 10 }]}>TEAM B</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillStrip}>
                {teams.map((t) => (
                  <TouchableOpacity
                    key={`b_${t._id}`}
                    style={[
                      styles.selectPill,
                      {
                        backgroundColor: teamBId === t._id ? colors.secondary : colors.surfaceLighter,
                        borderColor: colors.border,
                      },
                    ]}
                    onPress={() => setTeamBId(t._id)}
                  >
                    <Text style={{ color: teamBId === t._id ? '#000' : colors.text, fontSize: 12, fontWeight: '800' }}>
                      {t.shortName || t.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Format & Pitch */}
              <Text style={[styles.label, { color: colors.textMuted, marginTop: 10 }]}>FORMAT & PITCH</Text>
              <View style={styles.optionRow}>
                {(['T20', 'ODI'] as const).map((fmt) => (
                  <TouchableOpacity
                    key={fmt}
                    style={[
                      styles.selectPill,
                      { backgroundColor: format === fmt ? colors.primary : colors.surfaceLighter, borderColor: colors.border },
                    ]}
                    onPress={() => setFormat(fmt)}
                  >
                    <Text style={{ color: format === fmt ? '#000' : colors.text, fontSize: 12, fontWeight: '800' }}>{fmt}</Text>
                  </TouchableOpacity>
                ))}
                {(['balanced', 'batting', 'bowling_pace', 'bowling_spin'] as const).map((p) => (
                  <TouchableOpacity
                    key={p}
                    style={[
                      styles.selectPill,
                      { backgroundColor: pitchType === p ? colors.accent : colors.surfaceLighter, borderColor: colors.border },
                    ]}
                    onPress={() => setPitchType(p)}
                  >
                    <Text style={{ color: pitchType === p ? colors.primary : colors.textMuted, fontSize: 11, fontWeight: '700' }}>
                      {p.replace('_', ' ')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Optional Venue & Toss */}
              {venues.length > 0 ? (
                <>
                  <Text style={[styles.label, { color: colors.textMuted, marginTop: 10 }]}>VENUE (OPTIONAL)</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillStrip}>
                    <TouchableOpacity
                      style={[styles.selectPill, { backgroundColor: !venueId ? colors.accent : colors.surfaceLighter, borderColor: colors.border }]}
                      onPress={() => setVenueId('')}
                    >
                      <Text style={{ color: !venueId ? colors.primary : colors.textMuted, fontSize: 11, fontWeight: '700' }}>Any</Text>
                    </TouchableOpacity>
                    {venues.slice(0, 12).map((v) => (
                      <TouchableOpacity
                        key={v._id}
                        style={[styles.selectPill, { backgroundColor: venueId === v._id ? colors.accent : colors.surfaceLighter, borderColor: colors.border }]}
                        onPress={() => setVenueId(v._id)}
                      >
                        <Text style={{ color: venueId === v._id ? colors.primary : colors.text, fontSize: 11, fontWeight: '700' }}>
                          {v.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </>
              ) : null}

              <Text style={[styles.label, { color: colors.textMuted, marginTop: 10 }]}>TOSS WINNER (OPTIONAL)</Text>
              <View style={styles.optionRow}>
                <TouchableOpacity
                  style={[styles.selectPill, { backgroundColor: !tossWinnerId ? colors.accent : colors.surfaceLighter, borderColor: colors.border }]}
                  onPress={() => setTossWinnerId('')}
                >
                  <Text style={{ color: !tossWinnerId ? colors.primary : colors.textMuted, fontSize: 11, fontWeight: '700' }}>Unknown</Text>
                </TouchableOpacity>
                {[teamAId, teamBId].filter(Boolean).map((tid, idx) => {
                  const found = teams.find((t) => t._id === tid);
                  return (
                    <TouchableOpacity
                      key={`toss_${tid}_${idx}`}
                      style={[styles.selectPill, { backgroundColor: tossWinnerId === tid ? colors.accent : colors.surfaceLighter, borderColor: colors.border }]}
                      onPress={() => setTossWinnerId(tid)}
                    >
                      <Text style={{ color: tossWinnerId === tid ? colors.primary : colors.text, fontSize: 11, fontWeight: '700' }}>
                        {found?.shortName || found?.name || 'Team'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={[styles.runBtn, { backgroundColor: colors.primary }]}
                onPress={handlePredict}
                disabled={predicting}
              >
                {predicting ? (
                  <ActivityIndicator size="small" color="#000" />
                ) : (
                  <Text style={{ color: '#000', fontWeight: '900', fontSize: 14 }}>Run ML Prediction</Text>
                )}
              </TouchableOpacity>
            </Card>

            {errorMsg ? (
              <Card style={{ borderColor: colors.error + '66' }}>
                <Text style={{ color: colors.error, fontSize: 12, fontWeight: '700' }}>{errorMsg}</Text>
              </Card>
            ) : null}

            {/* Prediction Output */}
            {prediction ? (
              <>
                <Card style={{ borderColor: colors.warning + '60' }}>
                  <Text style={{ color: colors.warning, fontSize: 11, fontWeight: '900' }}>
                    PREDICTION DISCLAIMER (NOT ACTUAL RESULT)
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 3 }}>
                    {prediction.disclaimer}
                  </Text>
                </Card>

                {!prediction.sufficientData ? (
                  <Card style={{ borderColor: colors.error + '44' }}>
                    <Text style={[styles.sectionTitle, { color: colors.error }]}>
                      Insufficient Historical Data for ML Prediction
                    </Text>
                    <Text style={{ color: colors.text, fontSize: 13, lineHeight: 19, marginTop: 6 }}>
                      {prediction.limitationReason}
                    </Text>
                    {prediction.observedHeadToHead ? (
                      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 8 }}>
                        Observed H2H in DB: {prediction.observedHeadToHead.played} matches ({prediction.teamA.name} {prediction.observedHeadToHead.teamAWins}W - {prediction.teamB.name} {prediction.observedHeadToHead.teamBWins}W)
                      </Text>
                    ) : null}
                  </Card>
                ) : (
                  <>
                    {/* Win Probabilities */}
                    <Card>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.sectionTitle, { color: colors.text }]}>Win Probability Projection</Text>
                        {prediction.confidence ? (
                          <View style={[styles.badge, { backgroundColor: colors.accent }]}>
                            <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '900' }}>
                              Confidence: {prediction.confidence.score}% ({prediction.confidence.tier})
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      <View style={styles.probLabelsRow}>
                        <Text style={{ color: colors.primary, fontSize: 15, fontWeight: '900' }}>
                          {prediction.teamA.name}: {prediction.teamA.winProbability}%
                        </Text>
                        <Text style={{ color: colors.secondary, fontSize: 15, fontWeight: '900' }}>
                          {prediction.teamB.name}: {prediction.teamB.winProbability}%
                        </Text>
                      </View>

                      <View style={[styles.probBarTrack, { backgroundColor: colors.secondary }]}>
                        <View
                          style={{
                            width: `${prediction.teamA.winProbability || 50}%`,
                            height: '100%',
                            backgroundColor: colors.primary,
                          }}
                        />
                      </View>

                      {prediction.expectedScoreRange ? (
                        <View style={[styles.scoreBox, { backgroundColor: colors.surfaceLighter }]}>
                          <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700' }}>
                            EXPECTED 1ST INNINGS RANGE
                          </Text>
                          <Text style={{ color: colors.gold, fontSize: 18, fontWeight: '900', marginTop: 2 }}>
                            {prediction.expectedScoreRange.low} – {prediction.expectedScoreRange.high} runs (Par: {prediction.expectedScoreRange.expected})
                          </Text>
                        </View>
                      ) : null}
                    </Card>

                    {/* Match Factors */}
                    {prediction.importantFactors && prediction.importantFactors.length > 0 ? (
                      <Card>
                        <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 8 }]}>
                          Model Feature Contributions
                        </Text>
                        <View style={{ gap: 8 }}>
                          {prediction.importantFactors.map((f) => (
                            <View key={f.factorKey} style={styles.rowBetween}>
                              <Text style={{ color: colors.text, fontSize: 12, flex: 1 }}>{f.factorLabel}</Text>
                              <Text
                                style={{
                                  color: f.favors === 'Team A' ? colors.primary : f.favors === 'Team B' ? colors.secondary : colors.textMuted,
                                  fontSize: 11,
                                  fontWeight: '800',
                                }}
                              >
                                {f.favors} ({f.impactScore > 0 ? '+' : ''}{f.impactScore})
                              </Text>
                            </View>
                          ))}
                        </View>
                      </Card>
                    ) : null}

                    {/* Key Players */}
                    {prediction.keyPlayers ? (
                      <Card>
                        <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 8 }]}>Key Players to Watch</Text>
                        {[prediction.keyPlayers.teamA, prediction.keyPlayers.teamB].map((side, idx) => (
                          <View key={idx} style={{ marginBottom: 10 }}>
                            <Text style={{ color: idx === 0 ? colors.primary : colors.secondary, fontWeight: '800', fontSize: 12, marginBottom: 4 }}>
                              {side.teamName}
                            </Text>
                            {side.topBatters.map((b: any) => (
                              <Text key={b.playerId} style={{ color: colors.text, fontSize: 12 }}>
                                • {b.name} — {b.runs} runs (SR {b.strikeRate})
                              </Text>
                            ))}
                            {side.topBowlers.map((bw: any) => (
                              <Text key={bw.playerId} style={{ color: colors.textMuted, fontSize: 12 }}>
                                • {bw.name} — {bw.wickets} wkts (Econ {bw.economy})
                              </Text>
                            ))}
                          </View>
                        ))}
                      </Card>
                    ) : null}
                  </>
                )}
              </>
            ) : null}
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
  label: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, marginBottom: 6 },
  pillStrip: { gap: 8, paddingRight: 12 },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  selectPill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  runBtn: { marginTop: 14, paddingVertical: 13, borderRadius: 12, alignItems: 'center' },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  probLabelsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, marginBottom: 6 },
  probBarTrack: { height: 12, borderRadius: 6, overflow: 'hidden' },
  scoreBox: { marginTop: 12, padding: 10, borderRadius: 10, alignItems: 'center' },
});
