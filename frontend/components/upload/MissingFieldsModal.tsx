import React from 'react';
import {
  Modal,
  KeyboardAvoidingView,
  Platform,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
} from 'react-native';
import { useTheme } from '../Theme';
import { POPULAR_STADIUM_CHIPS } from '../../constants/stadiums';
import { MissingFieldItem } from '../../types/cricket';

interface MissingFieldsModalProps {
  visible: boolean;
  missingFields: MissingFieldItem[];
  onChangeField: (key: string, val: string) => void;
  onClose: () => void;
  onEditInTabs: () => void;
  onConfirm: () => void;
}

export const MissingFieldsModal: React.FC<MissingFieldsModalProps> = ({
  visible,
  missingFields,
  onChangeField,
  onClose,
  onEditInTabs,
  onConfirm,
}) => {
  const { colors } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.modalOverlay}
      >
        <View style={[styles.modalCard, { backgroundColor: colors.surface || '#1e1e1e', borderColor: colors.border }]}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>📝 Enter Missing Details</Text>
              <Text style={[styles.modalSubtitle, { color: colors.textMuted }]}>
                Scorecard scanned! Only {missingFields.length} field{missingFields.length > 1 ? 's were' : ' was'} not found on the image:
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Text style={{ color: colors.textMuted, fontSize: 18, fontWeight: '700' }}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 380, marginVertical: 12 }} keyboardShouldPersistTaps="handled">
            {missingFields.map((field, idx) => (
              <View key={field.key} style={styles.missingFieldRow}>
                <View style={styles.missingBadgeRow}>
                  <Text style={[styles.missingFieldBadge, { backgroundColor: colors.primary + '25', color: colors.primary }]}>
                    MISSING #{idx + 1}
                  </Text>
                  <Text style={[styles.missingFieldLabel, { color: colors.text }]}>{field.label}</Text>
                </View>

                {field.key === 'venueName' && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8, marginTop: 4 }}>
                    {POPULAR_STADIUM_CHIPS.map((chip) => {
                      const isSelected = field.value === chip.fullName;
                      return (
                        <TouchableOpacity
                          key={chip.shortName}
                          style={{
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            backgroundColor: isSelected ? colors.primary + '25' : colors.surfaceLighter,
                            borderColor: isSelected ? colors.primary : colors.border,
                            borderWidth: 1,
                            borderRadius: 12,
                            marginRight: 6,
                          }}
                          onPress={() => onChangeField(field.key, chip.fullName)}
                        >
                          <Text style={{ fontSize: 11, fontWeight: isSelected ? '700' : '500', color: isSelected ? colors.primary : colors.text }}>
                            {isSelected ? '✓ ' : ''}{chip.shortName}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}

                <TextInput
                  style={[styles.missingInput, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
                  placeholder={field.placeholder}
                  placeholderTextColor={colors.textMuted}
                  value={field.value}
                  onChangeText={(val) => onChangeField(field.key, val)}
                  autoCapitalize={field.key === 'teamName' || field.key === 'opponentTeam' || field.key === 'venueName' ? 'words' : 'none'}
                  keyboardType={field.key === 'overs' ? 'numeric' : 'default'}
                />
              </View>
            ))}
          </ScrollView>

          <View style={styles.modalActionsRow}>
            <TouchableOpacity style={[styles.skipBtn, { borderColor: colors.border }]} onPress={onEditInTabs}>
              <Text style={[styles.skipBtnText, { color: colors.textMuted }]}>Edit in Tabs</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.confirmBtn, { backgroundColor: colors.primary }]} onPress={onConfirm}>
              <Text style={styles.confirmBtnText}>Save & Proceed to Review ➔</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 500,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  closeBtn: {
    padding: 6,
  },
  missingFieldRow: {
    marginBottom: 14,
  },
  missingBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  missingFieldBadge: {
    fontSize: 10,
    fontWeight: '800',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
    overflow: 'hidden',
  },
  missingFieldLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  missingInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  skipBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtnText: {
    fontWeight: '700',
    fontSize: 13,
  },
  confirmBtn: {
    flex: 2,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 14,
  },
});
