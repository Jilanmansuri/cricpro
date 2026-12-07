import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useTheme } from './Theme';
import {
  ALL_DEFAULT_MAPPINGS,
  PlayerNameMappingItem,
  fetchNameMappings,
  upsertNameMapping,
  deleteNameMapping,
  applyMappingsToExistingPlayers,
} from '../services/nameMappingService';
import { clientCache } from '../services/cache';

interface NameMappingModalProps {
  visible: boolean;
  onClose: () => void;
  onMappingsUpdated?: (mappings: PlayerNameMappingItem[]) => void;
}

export const NameMappingModal: React.FC<NameMappingModalProps> = ({
  visible,
  onClose,
  onMappingsUpdated,
}) => {
  const { colors } = useTheme();
  const [activeType, setActiveType] = useState<'player' | 'team'>('player');
  const [mappings, setMappings] = useState<PlayerNameMappingItem[]>(ALL_DEFAULT_MAPPINGS);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [applyingExisting, setApplyingExisting] = useState(false);

  const [sourceName, setSourceName] = useState('');
  const [targetName, setTargetName] = useState('');
  const [teamTag, setTeamTag] = useState('CSK');

  const loadMappings = async () => {
    setLoading(true);
    try {
      const data = await fetchNameMappings();
      setMappings(data);
      onMappingsUpdated?.(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!visible) return;
    let active = true;
    fetchNameMappings()
      .then((data) => {
        if (!active) return;
        setMappings(data);
        onMappingsUpdated?.(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visible, onMappingsUpdated]);

  const filteredMappings = useMemo(
    () =>
      mappings.filter((m) =>
        activeType === 'team' ? m.mappingType === 'team' : m.mappingType !== 'team'
      ),
    [mappings, activeType]
  );

  const handleTabSwitch = (type: 'player' | 'team') => {
    setActiveType(type);
    setTeamTag(type === 'team' ? 'IPL' : 'CSK');
  };

  const handleAddMapping = async () => {
    if (saving) return;
    if (!sourceName.trim() || !targetName.trim()) {
      Alert.alert(
        'Required',
        activeType === 'team'
          ? 'Scorecard Team name (Left) aur Real Team name (Right) dono enter karein.'
          : 'Left side (WCC2 player) aur Right side (Original player) dono enter karein.'
      );
      return;
    }

    setSaving(true);
    try {
      await upsertNameMapping(
        sourceName.trim(),
        targetName.trim(),
        teamTag.trim() || (activeType === 'team' ? 'IPL' : 'Custom'),
        activeType
      );
      setSourceName('');
      setTargetName('');
      await loadMappings();
      Alert.alert(
        'Saved',
        activeType === 'team'
          ? 'Team auto-mapping rule saved!'
          : 'Player auto-mapping rule saved!'
      );
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || err.message || 'Failed to save mapping');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item: PlayerNameMappingItem) => {
    if (!item._id) {
      Alert.alert('Built-in Default', 'Yeh default rule hai. Aap naya rule same Left name se save karke ise override kar sakte hain.');
      return;
    }

    Alert.alert(
      'Delete Rule',
      `Remove mapping "${item.rawSourceName} → ${item.targetName}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteNameMapping(item._id!);
              await loadMappings();
            } catch (err: any) {
              Alert.alert('Error', err.response?.data?.message || 'Failed to delete');
            }
          },
        },
      ]
    );
  };

  const handleApplyExisting = async () => {
    if (applyingExisting) return;
    setApplyingExisting(true);
    try {
      const res = await applyMappingsToExistingPlayers();
      await clientCache.invalidateStatsCaches();
      Alert.alert(
        'Updated Existing Records',
        res?.message || 'Purane saved players & stats par mapping apply ho gayi!'
      );
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || err.message || 'Failed to update existing players');
    } finally {
      setApplyingExisting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.text }]}>Auto Player & Team Map</Text>
              <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                Scorecard ka Left name aane par automatic Right (Real) name set hoga
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Close auto-mapping modal">
              <Text style={{ color: colors.textMuted, fontSize: 18, fontWeight: '800' }}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Player vs Team Switcher */}
          <View style={[styles.typeTabBar, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <TouchableOpacity
              onPress={() => handleTabSwitch('player')}
              style={[styles.typeTab, activeType === 'player' && { backgroundColor: colors.primary }]}
            >
              <Text style={{ color: activeType === 'player' ? '#fff' : colors.textMuted, fontSize: 12, fontWeight: '800' }}>
                👤 Players
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleTabSwitch('team')}
              style={[styles.typeTab, activeType === 'team' && { backgroundColor: colors.primary }]}
            >
              <Text style={{ color: activeType === 'team' ? '#fff' : colors.textMuted, fontSize: 12, fontWeight: '800' }}>
                🛡️ Teams (WCC2 → Real)
              </Text>
            </TouchableOpacity>
          </View>

          {/* Add New Rule Form */}
          <View style={[styles.formCard, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Text style={[styles.formTitle, { color: colors.primary }]}>
              {activeType === 'team' ? '+ Add Scorecard Team → Real Team' : '+ Add WCC2 Player → Real Player'}
            </Text>
            <View style={styles.rowInputs}>
              <TextInput
                style={[styles.input, { flex: 1, backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
                placeholder={activeType === 'team' ? 'Left (e.g. Chennai Lions)' : 'Left (e.g. M Darshan)'}
                placeholderTextColor={colors.textMuted}
                value={sourceName}
                onChangeText={setSourceName}
              />
              <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 16 }}>→</Text>
              <TextInput
                style={[styles.input, { flex: 1, backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
                placeholder={activeType === 'team' ? 'Right (e.g. Chennai Super Kings)' : 'Right (e.g. Sanju Samson)'}
                placeholderTextColor={colors.textMuted}
                value={targetName}
                onChangeText={setTargetName}
              />
            </View>
            <View style={[styles.rowInputs, { marginTop: 8 }]}>
              <TextInput
                style={[styles.input, { width: 90, backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
                placeholder={activeType === 'team' ? 'Tag (IPL)' : 'Team (CSK)'}
                placeholderTextColor={colors.textMuted}
                value={teamTag}
                onChangeText={setTeamTag}
              />
              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: colors.primary }]}
                onPress={handleAddMapping}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.saveBtnText}>Save Rule</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Active Rules List */}
          <View style={styles.listHeader}>
            <Text style={[styles.listTitle, { color: colors.textMuted }]}>
              {activeType === 'team' ? `TEAM MAPPINGS (${filteredMappings.length})` : `PLAYER MAPPINGS (${filteredMappings.length})`}
            </Text>
            {activeType === 'player' && (
              <TouchableOpacity onPress={handleApplyExisting} disabled={applyingExisting}>
                <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>
                  {applyingExisting ? 'Applying...' : 'Fix Old Players ↻'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {loading ? (
            <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 20 }} />
          ) : (
            <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
              {filteredMappings.map((item, idx) => (
                <View
                  key={`${item.mappingType}_${item.sourceName}_${idx}`}
                  style={[styles.ruleRow, { borderBottomColor: colors.border }]}
                >
                  <View style={[styles.tagBadge, { backgroundColor: colors.primary + '18' }]}>
                    <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '800' }}>
                      {item.teamTag || (activeType === 'team' ? 'IPL' : 'CSK')}
                    </Text>
                  </View>
                  <Text style={[styles.leftName, { color: colors.textMuted }]} numberOfLines={1}>
                    {item.rawSourceName}
                  </Text>
                  <Text style={{ color: colors.primary, fontWeight: '900', marginHorizontal: 6 }}>→</Text>
                  <Text style={[styles.rightName, { color: colors.text }]} numberOfLines={1}>
                    {item.targetName}
                  </Text>
                  {item._id ? (
                    <TouchableOpacity onPress={() => handleDelete(item)} style={{ padding: 4 }}>
                      <Text style={{ color: colors.error || '#EF4444', fontSize: 13, fontWeight: '800' }}>✕</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    padding: 16,
    maxHeight: '88%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    marginBottom: 10,
  },
  title: {
    fontSize: 17,
    fontWeight: '900',
  },
  subtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  typeTabBar: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    padding: 3,
    gap: 4,
    marginBottom: 10,
  },
  typeTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  formCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  formTitle: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 8,
  },
  rowInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
    fontWeight: '600',
  },
  saveBtn: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 13,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  listTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  list: {
    maxHeight: 300,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  tagBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 8,
  },
  leftName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  rightName: {
    flex: 1.2,
    fontSize: 13,
    fontWeight: '800',
  },
});
