import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useTheme } from '../../components/Theme';
import { HamburgerIcon } from '../../components/Icons';
import { useDrawerStore } from '../../store/drawerStore';
import Card from '../../components/Card';
import { HorizontalBarChart } from '../../components/Charts';
import { askCricketAnalyst } from '../../services/intelligenceService';
import { AnalystChatMessage } from '../../types/cricket';

const QUICK_PROMPTS = [
  'Who has the best strike rate overall?',
  'Who are the top wicket takers and best economy bowlers?',
  'Who is the most consistent performer in recent matches?',
  'Summarize recent match results and MVPs',
];

export default function AiAnalystScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { openDrawer } = useDrawerStore();
  const params = useLocalSearchParams<{ playerId?: string; matchId?: string; teamId?: string; prompt?: string }>();

  const [input, setInput] = useState(typeof params.prompt === 'string' ? params.prompt : '');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [messages, setMessages] = useState<AnalystChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Ask me anything about your players, match history, tournament leaders, strike rates, or bowling figures. Answers are grounded strictly in your verified CricPro MongoDB records.',
      followUpSuggestions: QUICK_PROMPTS.slice(0, 3),
    },
  ]);

  const scrollRef = useRef<ScrollView>(null);

  const sendQuestion = useCallback(async (rawText?: string) => {
    const q = (rawText ?? input).trim();
    if (!q || loading) return;

    const userMsg: AnalystChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: q,
    };

    const historyForApi = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    if (!rawText) setInput('');
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await askCricketAnalyst({
        question: q,
        history: historyForApi,
        context: {
          playerId: typeof params.playerId === 'string' ? params.playerId : undefined,
          matchId: typeof params.matchId === 'string' ? params.matchId : undefined,
          teamId: typeof params.teamId === 'string' ? params.teamId : undefined,
        },
      });

      const payload = res?.data;
      const assistantMsg: AnalystChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: payload?.answer || 'No response returned.',
        engine: payload?.engine,
        verifiedFactsCount: payload?.verifiedFactsCount,
        dataLimitations: payload?.dataLimitations,
        comparisonTable: payload?.comparisonTable,
        chartData: payload?.chartData,
        followUpSuggestions: payload?.followUpSuggestions,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to reach AI Analyst service.');
    } finally {
      setLoading(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  }, [input, loading, messages, params.matchId, params.playerId, params.teamId]);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
            paddingTop: Math.max(insets.top, 14),
          },
        ]}
      >
        <TouchableOpacity onPress={openDrawer} style={styles.menuBtn}>
          <HamburgerIcon color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>AI Cricket Analyst</Text>
          <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
            Grounded in Verified CricPro Stats
          </Text>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.chatContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Quick prompt starters */}
        {messages.length <= 1 ? (
          <View style={styles.quickBox}>
            <Text style={[styles.quickLabel, { color: colors.textMuted }]}>TRY ASKING</Text>
            <View style={styles.chipWrap}>
              {QUICK_PROMPTS.map((q) => (
                <TouchableOpacity
                  key={q}
                  style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  onPress={() => sendQuestion(q)}
                >
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{q}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}

        {messages.map((msg) => (
          <View
            key={msg.id}
            style={[
              styles.msgWrap,
              msg.role === 'user' ? styles.userWrap : styles.assistantWrap,
            ]}
          >
            <Card
              style={{
                backgroundColor: msg.role === 'user' ? colors.primary + '1A' : colors.surface,
                borderColor: msg.role === 'user' ? colors.primary : colors.border,
              }}
            >
              <View style={styles.msgHeader}>
                <Text
                  style={{
                    color: msg.role === 'user' ? colors.primary : colors.secondary,
                    fontSize: 11,
                    fontWeight: '900',
                  }}
                >
                  {msg.role === 'user' ? 'YOU' : 'CRICPRO AI ANALYST'}
                </Text>
                {msg.verifiedFactsCount !== undefined ? (
                  <Text style={{ color: colors.textMuted, fontSize: 10 }}>
                    {msg.verifiedFactsCount} DB records checked
                  </Text>
                ) : null}
              </View>

              <Text style={[styles.msgText, { color: colors.text }]}>{msg.content}</Text>

              {msg.dataLimitations && msg.dataLimitations.length > 0 ? (
                <View style={[styles.limitationBox, { backgroundColor: colors.surfaceLighter }]}>
                  <Text style={{ color: colors.warning, fontSize: 10, fontWeight: '800', marginBottom: 2 }}>
                    DATA LIMITATIONS
                  </Text>
                  {msg.dataLimitations.map((lim, i) => (
                    <Text key={i} style={{ color: colors.textMuted, fontSize: 11 }}>
                      • {lim}
                    </Text>
                  ))}
                </View>
              ) : null}

              {msg.comparisonTable && msg.comparisonTable.rows?.length > 0 ? (
                <View style={[styles.tableBox, { borderColor: colors.border }]}>
                  <Text style={[styles.tableTitle, { color: colors.text }]}>
                    {msg.comparisonTable.title}
                  </Text>
                  <View style={[styles.tableRow, { backgroundColor: colors.surfaceLighter }]}>
                    {msg.comparisonTable.headers.map((h, i) => (
                      <Text key={i} style={[styles.tableCellHeader, { color: colors.text }]} numberOfLines={1}>
                        {h}
                      </Text>
                    ))}
                  </View>
                  {msg.comparisonTable.rows.map((row, rIdx) => (
                    <View key={rIdx} style={[styles.tableRow, { borderTopColor: colors.border, borderTopWidth: 1 }]}>
                      {row.map((cell, cIdx) => (
                        <Text key={cIdx} style={[styles.tableCell, { color: cIdx === 0 ? colors.textMuted : colors.text }]}>
                          {cell}
                        </Text>
                      ))}
                    </View>
                  ))}
                </View>
              ) : null}

              {msg.chartData && msg.chartData.items?.length > 0 ? (
                <View style={{ marginTop: 10 }}>
                  <HorizontalBarChart
                    title={msg.chartData.title}
                    unit={msg.chartData.unit}
                    items={msg.chartData.items}
                  />
                </View>
              ) : null}

              {msg.followUpSuggestions && msg.followUpSuggestions.length > 0 ? (
                <View style={styles.followUpWrap}>
                  {msg.followUpSuggestions.map((f, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={[styles.followUpPill, { backgroundColor: colors.surfaceLighter, borderColor: colors.border }]}
                      onPress={() => sendQuestion(f)}
                    >
                      <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>↗ {f}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}
            </Card>
          </View>
        ))}

        {loading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>
              Querying verified database & analyzing cricket stats...
            </Text>
          </View>
        ) : null}

        {errorMsg ? (
          <Card style={{ borderColor: colors.error + '66' }}>
            <Text style={{ color: colors.error, fontSize: 12, fontWeight: '700' }}>{errorMsg}</Text>
          </Card>
        ) : null}
      </ScrollView>

      {/* Bottom Input Bar */}
      <View
        style={[
          styles.inputBar,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: colors.surfaceLighter,
              color: colors.text,
              borderColor: colors.border,
            },
          ]}
          placeholder="Ask about players, strike rates, comparisons..."
          placeholderTextColor={colors.textMuted}
          value={input}
          onChangeText={setInput}
          multiline
          maxLength={600}
        />
        <TouchableOpacity
          style={[
            styles.sendBtn,
            { backgroundColor: input.trim() && !loading ? colors.primary : colors.surfaceLighter },
          ]}
          onPress={() => sendQuestion()}
          disabled={!input.trim() || loading}
        >
          <Text style={{ color: input.trim() && !loading ? '#000' : colors.textMuted, fontWeight: '900', fontSize: 13 }}>
            Ask
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  menuBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '900' },
  chatContent: { padding: 16, paddingBottom: 28, gap: 10 },
  quickBox: { marginBottom: 4 },
  quickLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 8 },
  chipWrap: { gap: 8 },
  chip: { padding: 11, borderRadius: 10, borderWidth: 1 },
  msgWrap: { width: '100%' },
  userWrap: { alignItems: 'flex-end' },
  assistantWrap: { alignItems: 'stretch' },
  msgHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  msgText: { fontSize: 13.5, lineHeight: 20 },
  limitationBox: { marginTop: 10, padding: 8, borderRadius: 8, gap: 2 },
  tableBox: { marginTop: 10, borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  tableTitle: { fontSize: 12, fontWeight: '800', padding: 8 },
  tableRow: { flexDirection: 'row', paddingHorizontal: 8, paddingVertical: 6 },
  tableCellHeader: { flex: 1, fontSize: 11, fontWeight: '900' },
  tableCell: { flex: 1, fontSize: 11 },
  followUpWrap: { marginTop: 10, gap: 6 },
  followUpPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    maxHeight: 100,
    fontSize: 14,
  },
  sendBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
