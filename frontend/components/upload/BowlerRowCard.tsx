import React, { memo } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import Card from '../Card';
import { TrashIcon } from '../Icons';
import { useTheme } from '../Theme';
import { PlayerAutocomplete } from './PlayerAutocomplete';
import { PlayerSummary, UploadBowlerRow } from '../../types/cricket';

interface BowlerRowCardProps {
  bowler: UploadBowlerRow;
  players: PlayerSummary[];
  onBlurTransform: (val: string) => string;
  onUpdate: (id: string, field: keyof UploadBowlerRow, value: string) => void;
  onRemove: (id: string) => void;
}

export const BowlerRowCard = memo<BowlerRowCardProps>(({
  bowler,
  players,
  onBlurTransform,
  onUpdate,
  onRemove,
}) => {
  const { colors } = useTheme();

  return (
    <Swipeable
      renderRightActions={() => (
        <TouchableOpacity style={styles.deleteAction} onPress={() => onRemove(bowler.id)}>
          <TrashIcon color="#fff" />
        </TouchableOpacity>
      )}
    >
      <Card style={styles.rowCard}>
        <View style={[styles.inputGroup, { zIndex: 10 }]}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Bowler Name</Text>
          <PlayerAutocomplete
            value={bowler.name}
            onChangeText={(t) => onUpdate(bowler.id, 'name', t)}
            onBlurTransform={onBlurTransform}
            players={players}
          />
        </View>
        <View style={styles.rowInputs}>
          <View style={[styles.inputGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textMuted }]}>O</Text>
            <TextInput
              style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
              value={bowler.overs}
              onChangeText={(t) => onUpdate(bowler.id, 'overs', t)}
              keyboardType="numeric"
            />
          </View>
          <View style={[styles.inputGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textMuted }]}>M</Text>
            <TextInput
              style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
              value={bowler.maidens}
              onChangeText={(t) => onUpdate(bowler.id, 'maidens', t)}
              keyboardType="numeric"
            />
          </View>
          <View style={[styles.inputGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textMuted }]}>R</Text>
            <TextInput
              style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
              value={bowler.runs}
              onChangeText={(t) => onUpdate(bowler.id, 'runs', t)}
              keyboardType="numeric"
            />
          </View>
          <View style={[styles.inputGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textMuted }]}>W</Text>
            <TextInput
              style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
              value={bowler.wickets}
              onChangeText={(t) => onUpdate(bowler.id, 'wickets', t)}
              keyboardType="numeric"
            />
          </View>
        </View>
      </Card>
    </Swipeable>
  );
});
BowlerRowCard.displayName = 'BowlerRowCard';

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
});
