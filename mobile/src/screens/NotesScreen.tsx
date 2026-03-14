import React, { useEffect, useState, useCallback } from 'react'
import {
  View, Text, TextInput, FlatList, TouchableOpacity,
  StyleSheet, Alert, ScrollView, ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useNotes } from '../hooks/useNotes'
import { Note } from '../types'
import { colors, radii, spacing } from '../theme'

type Mode = 'list' | 'detail' | 'edit' | 'create'

export default function NotesScreen() {
  const { notes, loading, load, create, update, remove } = useNotes()
  const [mode, setMode] = useState<Mode>('list')
  const [selected, setSelected] = useState<Note | null>(null)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState({ title: '', content: '' })

  useEffect(() => { load() }, [])

  const handleSearch = useCallback((q: string) => {
    setSearch(q)
    load(q || undefined)
  }, [load])

  const openCreate = useCallback(() => {
    setForm({ title: '', content: '' })
    setSelected(null)
    setMode('create')
  }, [])

  const openDetail = useCallback((note: Note) => {
    setSelected(note)
    setMode('detail')
  }, [])

  const openEdit = useCallback((note: Note) => {
    setForm({ title: note.title, content: note.content })
    setSelected(note)
    setMode('edit')
  }, [])

  const saveCreate = useCallback(async () => {
    if (!form.title.trim() && !form.content.trim()) return
    await create({ title: form.title || 'Untitled', content: form.content })
    setMode('list')
  }, [form, create])

  const saveEdit = useCallback(async () => {
    if (!selected) return
    await update(selected.id, { title: form.title, content: form.content })
    setMode('list')
    setSelected(null)
  }, [selected, form, update])

  const handleDelete = useCallback((note: Note) => {
    Alert.alert('Delete Note', `Delete "${note.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          await remove(note.id)
          if (mode === 'detail') setMode('list')
        }
      },
    ])
  }, [remove, mode])

  // LIST view
  if (mode === 'list') {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.listHeader}>
          <View style={styles.listHeaderTop}>
            <Text style={styles.pageTitle}>Notes</Text>
            <TouchableOpacity onPress={openCreate} style={styles.newBtn}>
              <Ionicons name="add" size={18} color="#fff" />
              <Text style={styles.newBtnText}>New</Text>
            </TouchableOpacity>
          </View>
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={handleSearch}
            placeholder="Search notes…"
            placeholderTextColor={colors.textMuted}
          />
        </View>
        {loading && <ActivityIndicator color={colors.accent} style={styles.loader} />}
        <FlatList
          data={notes}
          keyExtractor={(n) => n.id}
          contentContainerStyle={notes.length === 0 ? styles.emptyContainer : undefined}
          renderItem={({ item }) => (
            <TouchableOpacity onPress={() => openDetail(item)} style={styles.noteItem}>
              <View style={styles.noteItemTop}>
                <Text style={styles.noteItemTitle} numberOfLines={1}>
                  {item.pinned ? '📌 ' : ''}{item.title}
                </Text>
                {item.ai_created && (
                  <View style={styles.aiBadge}><Text style={styles.aiBadgeText}>AI</Text></View>
                )}
              </View>
              <Text style={styles.noteItemDate}>
                {new Date(item.updated_at).toLocaleDateString()}
              </Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            !loading ? <Text style={styles.emptyText}>No notes yet.</Text> : null
          }
        />
      </SafeAreaView>
    )
  }

  // DETAIL view
  if (mode === 'detail' && selected) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.detailHeader}>
          <TouchableOpacity onPress={() => setMode('list')} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.detailTitle} numberOfLines={1}>{selected.title}</Text>
          <TouchableOpacity onPress={() => openEdit(selected)} style={styles.editBtn}>
            <Ionicons name="pencil" size={18} color={colors.accent} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => handleDelete(selected)} style={styles.editBtn}>
            <Ionicons name="trash-outline" size={18} color={colors.red} />
          </TouchableOpacity>
        </View>
        <ScrollView style={styles.detailBody} contentContainerStyle={styles.detailContent}>
          <Text style={styles.detailMeta}>
            Updated {new Date(selected.updated_at).toLocaleString()}
          </Text>
          <Text style={styles.detailText}>
            {selected.content || <Text style={{ color: colors.textMuted }}>Empty note.</Text>}
          </Text>
        </ScrollView>
      </SafeAreaView>
    )
  }

  // CREATE / EDIT view
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.detailHeader}>
        <TouchableOpacity onPress={() => setMode(selected ? 'detail' : 'list')} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.detailTitle}>{mode === 'create' ? 'New Note' : 'Edit Note'}</Text>
        <TouchableOpacity
          onPress={mode === 'create' ? saveCreate : saveEdit}
          style={styles.saveBtn}
        >
          <Text style={styles.saveBtnText}>Save</Text>
        </TouchableOpacity>
      </View>
      <ScrollView style={styles.editBody} keyboardShouldPersistTaps="handled">
        <TextInput
          style={styles.editTitle}
          value={form.title}
          onChangeText={(v) => setForm({ ...form, title: v })}
          placeholder="Title"
          placeholderTextColor={colors.textMuted}
          returnKeyType="next"
        />
        <TextInput
          style={styles.editContent}
          value={form.content}
          onChangeText={(v) => setForm({ ...form, content: v })}
          placeholder="Write your note…"
          placeholderTextColor={colors.textMuted}
          multiline
          textAlignVertical="top"
        />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  listHeader: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.bgSurface,
    gap: spacing.sm,
  },
  listHeaderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  newBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  searchInput: {
    height: 38,
    backgroundColor: colors.bgElevated,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    color: colors.textPrimary,
    fontSize: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  loader: {
    marginTop: 20,
  },
  noteItem: {
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  noteItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  noteItemTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  noteItemDate: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 3,
  },
  aiBadge: {
    backgroundColor: colors.accentLight,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 8,
  },
  aiBadgeText: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: '700',
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
  },
  // Detail
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.bgSurface,
    gap: spacing.sm,
  },
  backBtn: {
    padding: 4,
  },
  editBtn: {
    padding: 6,
  },
  detailTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  saveBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    backgroundColor: colors.accent,
    borderRadius: radii.sm,
  },
  saveBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  detailBody: {
    flex: 1,
  },
  detailContent: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  detailMeta: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: spacing.sm,
  },
  detailText: {
    color: colors.textSecondary,
    fontSize: 15,
    lineHeight: 24,
  },
  // Edit
  editBody: {
    flex: 1,
    padding: spacing.md,
  },
  editTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.textPrimary,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing.md,
  },
  editContent: {
    flex: 1,
    fontSize: 15,
    lineHeight: 24,
    color: colors.textSecondary,
    minHeight: 300,
  },
})
