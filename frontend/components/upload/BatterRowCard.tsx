import React, { memo } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import Card from '../Card';
import { TrashIcon } from '../Icons';
import { useTheme } from '../Theme';
import { PlayerAutocomplete } from './PlayerAutocomplete';
import { PlayerSummary, UploadBatterRow } from '../../types/cricket';

interface BatterRowCardProps {
  batter: UploadBatterRow;
  players: PlayerSummary[];
  onBlurTransform: (val: string) => string;
  onUpdate: (id: string, field: keyof UploadBatterRow, value: string) => void;
  onRemove: (id: string) => void;
  dismissalPlaceholder?: string;
}

export const BatterRowCard = memo<BatterRowCardProps>(({
  batter,
  players,
  onBlurTransform,
  onUpdate,
  onRemove,
  dismissalPlaceholder = 'e.g. c Warner b Starc',
}) => {
  const { colors } = useTheme();
  const runsNum = Number(batter.runs) || 0;

  return (
    <Swipeable
      renderRightActions={() => (
        <TouchableOpacity style={styles.deleteAction} onPress={() => onRemove(batter.id)}>
          <TrashIcon color="#fff" />
        </TouchableOpacity>
      )}
    >
      <Card style={styles.rowCard}>
        <View style={styles.rowInputs}>
          <View style={[styles.inputGroup, { flex: 2, zIndex: 10 }]}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Player Name</Text>
            <PlayerAutocomplete
              value={batter.name}
              onChangeText={(t) => onUpdate(batter.id, 'name', t)}
              onBlurTransform={onBlurTransform}
              players={players}
            />
          </View>
          <View style={[styles.inputGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Status</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
              value={batter.outStatus}
              onChangeText={(t) => onUpdate(batter.id, 'outStatus', t)}
              placeholder="out/not_out/DNB"
              placeholderTextColor={colors.textMuted}
            />
          </View>
        </View>

        <View style={styles.rowInputs}>
          <View style={[styles.inputGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textMuted }]}>R</Text>
            <TextInput
              style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
              value={batter.runs}
              onChangeText={(t) => onUpdate(batter.id, 'runs', t)}
              keyboardType="numeric"
            />
          </View>
          <View style={[styles.inputGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textMuted }]}>B</Text>
            <TextInput
              style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
              value={batter.balls}
              onChangeText={(t) => onUpdate(batter.id, 'balls', t)}
              keyboardType="numeric"
            />
          </View>
          <View style={[styles.inputGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textMuted }]}>4s</Text>
            <TextInput
              style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
              value={batter.fours}
              onChangeText={(t) => onUpdate(batter.id, 'fours', t)}
              keyboardType="numeric"
            />
          </View>
          <View style={[styles.inputGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textMuted }]}>6s</Text>
            <TextInput
              style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
              value={batter.sixes}
              onChangeText={(t) => onUpdate(batter.id, 'sixes', t)}
              keyboardType="numeric"
            />
          </View>
        </View>

        {runsNum >= 50 && (
          <View
            style={[
              styles.milestoneCardBox,
              { backgroundColor: colors.surfaceLighter || 'rgba(255,255,255,0.04)', borderColor: colors.primary + '50' },
            ]}
          >
            <View style={{ flex: 1 }}>
              <View style={styles.milestoneLabelRow}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: colors.primary }}>
                  ⚡ 50 Reached In (Fastest 50 Record)?
                </Text>
                <Text style={{ fontSize: 11, color: colors.textMuted }}>(Optional)</Text>
              </View>
              <View style={styles.inlineInputGroup}>
                <TextInput
                  style={[styles.milestoneInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.primary + '60' }]}
                  value={batter.fastestFiftyBalls || ''}
                  onChangeText={(t) => onUpdate(batter.id, 'fastestFiftyBalls', t)}
                  placeholder={Number(batter.balls) > 0 ? `e.g. ${batter.balls}` : 'e.g. 15'}
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                />
                <View style={[styles.inlineInputBadge, { backgroundColor: colors.primary + '25' }]}>
                  <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 11 }}>BALLS</Text>
                </View>
              </View>
            </View>

            {runsNum >= 100 && (
              <View style={[styles.centuryMilestoneSection, { borderTopColor: colors.border }]}>
                <View style={styles.milestoneLabelRow}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#10B981' }}>
                    💯 100 Reached In (Fastest 100 Record)?
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>(Optional)</Text>
                </View>
                <View style={styles.inlineInputGroup}>
                  <TextInput
                    style={[styles.milestoneInput, { backgroundColor: colors.surface, color: colors.text, borderColor: '#10B98160' }]}
                    value={batter.fastestHundredBalls || ''}
                    onChangeText={(t) => onUpdate(batter.id, 'fastestHundredBalls', t)}
                    placeholder={Number(batter.balls) > 0 ? `e.g. ${batter.balls}` : 'e.g. 35'}
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                  />
                  <View style={[styles.inlineInputBadge, { backgroundColor: '#10B98125' }]}>
                    <Text style={{ color: '#10B981', fontWeight: '900', fontSize: 11 }}>BALLS</Text>
                  </View>
                </View>
              </View>
            )}
          </View>
        )}

        <View style={{ marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Text style={[styles.label, { color: colors.textMuted, fontSize: 11 }]}>
            Dismissal / Catch Details (Optional)
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                height: 42,
                paddingVertical: 8,
                paddingHorizontal: 12,
                fontSize: 13,
                backgroundColor: colors.surface,
                color: colors.text,
                borderColor: colors.border,
              },
            ]}
            value={batter.dismissalText || ''}
            onChangeText={(t) => onUpdate(batter.id, 'dismissalText', t)}
            placeholder={dismissalPlaceholder}
            placeholderTextColor={colors.textMuted}
          />
        </View>
      </Card>
    </Swipeable>
  );
});
BatterRowCard.displayName = 'BatterRowCard';

const styles = StyleSheet.create({
  rowCard: {
    padding: 16,
    marginBottom: 16,
    overflow: 'visible',
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 12,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  numberInput: {
    textAlign: 'center',
    paddingHorizontal: 4,
    fontWeight: '700',
  },
  deleteAction: {
    backgroundColor: '#ff3b30',
    justifyContent: 'center',
    alignItems: 'center',
    width: 70,
    height: '90%',
    borderRadius: 12,
    marginLeft: 10,
  },
  milestoneCardBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    marginTop: 10,
  },
  milestoneLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  centuryMilestoneSection: {
    flex: 1,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  inlineInputGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  milestoneInput: {
    flex: 1,
    height: 42,
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    fontSize: 14,
    fontWeight: '800',
  },
  inlineInputBadge: {
    paddingHorizontal: 10,
    height: 42,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
