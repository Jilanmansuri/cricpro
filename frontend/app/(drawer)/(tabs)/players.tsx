import React, { memo, useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity, Alert } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTheme } from '../../../components/Theme';
import Card from '../../../components/Card';
import Avatar from '../../../components/Avatar';
import api from '../../../services/api';
import { clientCache } from '../../../services/cache';
import { Button } from '../../../components/Button';
import { getDisplayPlayerName } from '../../../services/nameMappingService';
import { ErrorStateView, EmptyStateView, ListSkeletonGroup } from '../../../components/StateViews';
import { PlayerSummary } from '../../../types/cricket';

interface PlayerRowProps {
  item: PlayerSummary;
  isEditing: boolean;
  editPlayerName: string;
  onChangeEditName: (val: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onStartEdit: (item: PlayerSummary) => void;
  onConfirmDelete: (item: PlayerSummary) => void;
  onOpenProfile: (id: string) => void;
  colors: any;
  isSubmitting: boolean;
}

const PlayerRowItem = memo<PlayerRowProps>(({
  item,
  isEditing,
  editPlayerName,
  onChangeEditName,
  onSaveEdit,
  onCancelEdit,
  onStartEdit,
  onConfirmDelete,
  onOpenProfile,
  colors,
  isSubmitting,
}) => {
  const displayName = getDisplayPlayerName(item);

  return (
    <Card style={styles.card}>
      {isEditing ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TextInput
            value={editPlayerName}
            onChangeText={onChangeEditName}
            style={[styles.searchInput, { flex: 1, backgroundColor: colors.surface, color: colors.text, borderColor: colors.border, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, height: 40 }]}
          />
          <Button title="Save" onPress={onSaveEdit} variant="primary" isLoading={isSubmitting} style={{ width: 64, paddingVertical: 8 }} />
          <Button title="Cancel" onPress={onCancelEdit} variant="secondary" style={{ width: 70, paddingVertical: 8 }} />
        </View>
      ) : (
        <View style={styles.row}>
          <TouchableOpacity
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
            activeOpacity={0.7}
            onPress={() => onOpenProfile(item._id)}
          >
            <Avatar name={displayName} size={42} style={styles.avatar} />
            <View style={styles.info}>
              <Text style={[styles.name, { color: colors.text }]}>{displayName}</Text>
              <Text style={[styles.aliases, { color: colors.textMuted }]} numberOfLines={1}>
                Aliases: {item.aliases?.join(', ') || item.name}
              </Text>
            </View>
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: 8 }}>
            <TouchableOpacity
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              onPress={() => onStartEdit(item)}
            >
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              onPress={() => onConfirmDelete(item)}
            >
              <Text style={{ color: '#ef4444', fontWeight: '700', fontSize: 13 }}>Delete</Text>
            </TouchableOpacity>
            <TouchableOpacity
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              onPress={() => onOpenProfile(item._id)}
            >
              <Text style={[styles.arrow, { color: colors.primary }]}>→</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </Card>
  );
});
PlayerRowItem.displayName = 'PlayerRowItem';

export default function PlayersTab() {
  const { colors } = useTheme();
  const router = useRouter();

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [players, setPlayers] = useState<PlayerSummary[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');

  const [editPlayerId, setEditPlayerId] = useState<string | null>(null);
  const [editPlayerName, setEditPlayerName] = useState('');

  const requestSeqRef = useRef(0);
  const isFetchingMoreRef = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchPlayers = useCallback(async (pageNumber = 1, searchQuery = '', append = false) => {
    const seq = ++requestSeqRef.current;
    if (!append) setErrorMsg(null);

    try {
      const encodedSearch = encodeURIComponent(searchQuery);
      const res = await api.get(`/players?page=${pageNumber}&limit=15&search=${encodedSearch}`);
      if (seq !== requestSeqRef.current) return;

      if (res.data?.success) {
        const rows = Array.isArray(res.data.data) ? res.data.data : [];
        if (append) {
          setPlayers((prev) => {
            const existingIds = new Set(prev.map((p) => p._id));
            return [...prev, ...rows.filter((r: PlayerSummary) => !existingIds.has(r._id))];
          });
        } else {
          setPlayers(rows);
        }
        setTotalPages(res.data.pagination?.pages ?? 1);
      }
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return;
      if (!append) {
        setErrorMsg(err?.response?.data?.message || 'Failed to load players.');
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
      isFetchingMoreRef.current = false;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setPage(1);
      setIsLoading(true);
      fetchPlayers(1, debouncedSearch, false);
    }, [debouncedSearch, fetchPlayers])
  );

  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    setPage(1);
    fetchPlayers(1, debouncedSearch, false);
  }, [debouncedSearch, fetchPlayers]);

  const handleAddPlayer = useCallback(async () => {
    if (isSubmitting || !newPlayerName.trim()) return;
    setIsSubmitting(true);
    try {
      const res = await api.post('/players', { name: newPlayerName.trim() });
      if (res.data?.success) {
        setNewPlayerName('');
        setIsAdding(false);
        await clientCache.invalidateStatsCaches();
        handleRefresh();
      }
    } catch (err: any) {
      Alert.alert('Add Player Failed', err?.response?.data?.message || 'Could not add player.');
    } finally {
      setIsSubmitting(false);
    }
  }, [handleRefresh, isSubmitting, newPlayerName]);

  const handleUpdatePlayer = useCallback(async () => {
    if (isSubmitting || !editPlayerId || !editPlayerName.trim()) return;
    setIsSubmitting(true);
    try {
      const res = await api.put(`/players/${editPlayerId}`, { name: editPlayerName.trim() });
      if (res.data?.success) {
        setEditPlayerId(null);
        setEditPlayerName('');
        await clientCache.invalidateStatsCaches();
        handleRefresh();
      }
    } catch (err: any) {
      Alert.alert('Update Failed', err?.response?.data?.message || 'Could not update player.');
    } finally {
      setIsSubmitting(false);
    }
  }, [editPlayerId, editPlayerName, handleRefresh, isSubmitting]);

  const handleDeletePlayer = useCallback(async (id: string) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await api.delete(`/players/${id}`);
      if (res.data?.success) {
        await clientCache.invalidateStatsCaches();
        handleRefresh();
      }
    } catch (err: any) {
      Alert.alert('Delete Failed', err?.response?.data?.message || 'Could not delete player.');
    } finally {
      setIsSubmitting(false);
    }
  }, [handleRefresh, isSubmitting]);

  const handleConfirmDelete = useCallback((item: PlayerSummary) => {
    const label = getDisplayPlayerName(item);
    Alert.alert(
      'Delete Player',
      `Are you sure you want to delete "${label}"? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => handleDeletePlayer(item._id) },
      ]
    );
  }, [handleDeletePlayer]);

  const handleLoadMore = useCallback(() => {
    if (isFetchingMoreRef.current || isLoading || page >= totalPages) return;
    isFetchingMoreRef.current = true;
    const nextPage = page + 1;
    setPage(nextPage);
    fetchPlayers(nextPage, debouncedSearch, true);
  }, [debouncedSearch, fetchPlayers, isLoading, page, totalPages]);

  const handleOpenProfile = useCallback((id: string) => {
    router.push({ pathname: '/player-career', params: { id } });
  }, [router]);

  const handleStartEdit = useCallback((item: PlayerSummary) => {
    setEditPlayerId(item._id);
    setEditPlayerName(item.name);
  }, []);

  const handleCancelEdit = useCallback(() => {
    setEditPlayerId(null);
  }, []);

  const renderPlayerRow = useCallback(({ item }: { item: PlayerSummary }) => (
    <PlayerRowItem
      item={item}
      isEditing={editPlayerId === item._id}
      editPlayerName={editPlayerName}
      onChangeEditName={setEditPlayerName}
      onSaveEdit={handleUpdatePlayer}
      onCancelEdit={handleCancelEdit}
      onStartEdit={handleStartEdit}
      onConfirmDelete={handleConfirmDelete}
      onOpenProfile={handleOpenProfile}
      colors={colors}
      isSubmitting={isSubmitting}
    />
  ), [colors, editPlayerId, editPlayerName, handleCancelEdit, handleConfirmDelete, handleOpenProfile, handleStartEdit, handleUpdatePlayer, isSubmitting]);

  const keyExtractor = useCallback((item: PlayerSummary) => item._id, []);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={{ flexDirection: 'row', margin: 16, gap: 10 }}>
        <View style={[styles.searchContainer, { backgroundColor: colors.surface, borderColor: colors.border, flex: 1, margin: 0 }]}>
          <TextInput
            placeholder="Search players by name..."
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
            style={[styles.searchInput, { color: colors.text }]}
          />
        </View>
        <Button
          title={isAdding ? 'Cancel' : '+ Add'}
          onPress={() => setIsAdding((prev) => !prev)}
          variant={isAdding ? 'secondary' : 'primary'}
          style={{ width: 80 }}
        />
      </View>

      {isAdding && (
        <View style={{ paddingHorizontal: 16, marginBottom: 16, flexDirection: 'row', gap: 10 }}>
          <TextInput
            placeholder="New Player Name"
            placeholderTextColor={colors.textMuted}
            value={newPlayerName}
            onChangeText={setNewPlayerName}
            style={[styles.searchInput, { flex: 1, backgroundColor: colors.surface, color: colors.text, borderColor: colors.border, borderWidth: 1, borderRadius: 10, paddingHorizontal: 16 }]}
          />
          <Button title="Save" onPress={handleAddPlayer} variant="primary" isLoading={isSubmitting} style={{ width: 80 }} />
        </View>
      )}

      {isLoading && page === 1 ? (
        <ListSkeletonGroup count={6} itemHeight={76} />
      ) : errorMsg && players.length === 0 ? (
        <ErrorStateView message={errorMsg} onRetry={handleRefresh} />
      ) : (
        <FlatList
          data={players}
          keyExtractor={keyExtractor}
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.3}
          contentContainerStyle={styles.list}
          renderItem={renderPlayerRow}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          ListEmptyComponent={
            <EmptyStateView title="No players found" subtitle="No players matching your search criteria." />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1
  },
  searchContainer: {
    margin: 16,
    paddingHorizontal: 16,
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
  searchInput: {
    fontSize: 14,
    fontWeight: '600',
  },
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 90,
    gap: 10,
  },
  card: {
    padding: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    marginRight: 12,
  },
  info: {
    flex: 1,
  },
  name: {
    fontSize: 15,
    fontWeight: '800',
  },
  aliases: {
    fontSize: 11,
    marginTop: 4,
  },
  arrow: {
    fontSize: 18,
    fontWeight: '900',
    marginLeft: 8,
  },
  empty: {
    alignItems: 'center',
    marginTop: 40,
  },
});
