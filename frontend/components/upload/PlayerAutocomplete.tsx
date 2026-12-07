import React, { memo, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../Theme';
import { PlayerSummary } from '../../types/cricket';

interface PlayerAutocompleteProps {
  value: string;
  onChangeText: (text: string) => void;
  onBlurTransform?: (val: string) => string;
  players: PlayerSummary[];
}

export const PlayerAutocomplete = memo<PlayerAutocompleteProps>(({
  value,
  onChangeText,
  onBlurTransform,
  players,
}) => {
  const { colors } = useTheme();
  const [showSuggestions, setShowSuggestions] = useState(false);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return [];
    return players
      .filter((p) => {
        const nameLower = (p.name || '').toLowerCase();
        return nameLower.includes(q) && nameLower !== q;
      })
      .slice(0, 5);
  }, [players, value]);

  return (
    <View style={{ position: 'relative', zIndex: showSuggestions ? 999 : 1, overflow: 'visible' }}>
      <TextInput
        style={[
          styles.input,
          { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border },
        ]}
        value={value}
        onChangeText={(t) => {
          onChangeText(t);
          setShowSuggestions(true);
        }}
        onFocus={() => setShowSuggestions(true)}
        onBlur={() => {
          if (onBlurTransform && value) {
            const transformed = onBlurTransform(value);
            if (transformed && transformed !== value) {
              onChangeText(transformed);
            }
          }
          setTimeout(() => setShowSuggestions(false), 180);
        }}
        placeholder="Player Name"
        placeholderTextColor={colors.textMuted}
      />
      {showSuggestions && filtered.length > 0 && (
        <View
          style={[
            styles.dropdown,
            { backgroundColor: colors.surfaceLighter || '#2c2c2c', borderColor: colors.border },
          ]}
        >
          {filtered.map((p) => (
            <TouchableOpacity
              key={p._id}
              style={[styles.option, { borderBottomColor: colors.border }]}
              onPress={() => {
                onChangeText(p.name);
                setShowSuggestions(false);
              }}
            >
              <Text style={{ color: colors.text }}>{p.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
});
PlayerAutocomplete.displayName = 'PlayerAutocomplete';

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  dropdown: {
    position: 'absolute',
    top: 50,
    left: 0,
    right: 0,
    borderRadius: 8,
    elevation: 6,
    zIndex: 1000,
    borderWidth: 1,
  },
  option: {
    padding: 12,
    borderBottomWidth: 1,
  },
});
