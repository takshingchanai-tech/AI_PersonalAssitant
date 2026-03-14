import React, { useEffect, useState, useCallback } from 'react'
import {
  View, Text, TextInput, FlatList, TouchableOpacity,
  StyleSheet, Alert, Modal, Linking, Dimensions, ActivityIndicator,
  ScrollView,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useWebsites } from '../hooks/useWebsites'
import { Website } from '../types'
import { colors, radii, spacing } from '../theme'

const NUM_COLUMNS = 2
const { width } = Dimensions.get('window')
const CARD_WIDTH = (width - spacing.md * 2 - spacing.sm) / NUM_COLUMNS

export default function WebsitesScreen() {
  const { websites, loading, load, create, remove } = useWebsites()
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({ title: '', url: '', description: '' })

  useEffect(() => { load() }, [])

  const handleSave = useCallback(async () => {
    if (!form.title.trim() || !form.url.trim()) return
    const url = form.url.startsWith('http') ? form.url : `https://${form.url}`
    await create({ ...form, url })
    setForm({ title: '', url: '', description: '' })
    setShowModal(false)
  }, [form, create])

  const handleDelete = useCallback((site: Website) => {
    Alert.alert('Remove Website', `Remove "${site.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove(site.id) },
    ])
  }, [remove])

  const renderItem = ({ item, index }: { item: Website; index: number }) => {
    const isLeft = index % 2 === 0
    return (
      <View style={[styles.card, isLeft ? { marginRight: spacing.sm / 2 } : { marginLeft: spacing.sm / 2 }]}>
        {item.ai_created && (
          <View style={styles.aiBadge}>
            <Text style={styles.aiBadgeText}>AI</Text>
          </View>
        )}
        <View style={styles.cardTop}>
          <Ionicons name="globe-outline" size={18} color={colors.textMuted} />
          <TouchableOpacity onPress={() => Linking.openURL(item.url)} style={styles.cardTitleBtn}>
            <Text style={styles.cardTitle} numberOfLines={1}>{item.title}</Text>
          </TouchableOpacity>
        </View>
        {item.description ? (
          <Text style={styles.cardDesc} numberOfLines={2}>{item.description}</Text>
        ) : null}
        <Text style={styles.cardUrl} numberOfLines={1}>{item.url}</Text>
        <TouchableOpacity onPress={() => handleDelete(item)} style={styles.removeBtn}>
          <Text style={styles.removeBtnText}>Remove</Text>
        </TouchableOpacity>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.pageTitle}>Websites</Text>
        <TouchableOpacity onPress={() => setShowModal(true)} style={styles.addBtn}>
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      {loading && <ActivityIndicator color={colors.accent} style={styles.loader} />}

      <FlatList
        data={websites}
        keyExtractor={(w) => w.id}
        numColumns={NUM_COLUMNS}
        contentContainerStyle={styles.grid}
        renderItem={renderItem}
        ListEmptyComponent={
          !loading ? (
            <Text style={styles.emptyText}>
              No websites saved yet. The AI will auto-save URLs mentioned in chat.
            </Text>
          ) : null
        }
      />

      {/* Add website modal */}
      <Modal visible={showModal} transparent animationType="slide" onRequestClose={() => setShowModal(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowModal(false)}>
          <TouchableOpacity activeOpacity={1} style={styles.modalSheet}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.modalTitle}>Add Website</Text>

              <TextInput
                style={styles.modalInput}
                value={form.title}
                onChangeText={(v) => setForm({ ...form, title: v })}
                placeholder="Title *"
                placeholderTextColor={colors.textMuted}
                returnKeyType="next"
              />
              <TextInput
                style={styles.modalInput}
                value={form.url}
                onChangeText={(v) => setForm({ ...form, url: v })}
                placeholder="URL * (e.g. https://example.com)"
                placeholderTextColor={colors.textMuted}
                keyboardType="url"
                autoCapitalize="none"
                returnKeyType="next"
              />
              <TextInput
                style={styles.modalInput}
                value={form.description}
                onChangeText={(v) => setForm({ ...form, description: v })}
                placeholder="Description (optional)"
                placeholderTextColor={colors.textMuted}
                returnKeyType="done"
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  onPress={handleSave}
                  disabled={!form.title.trim() || !form.url.trim()}
                  style={[styles.modalSaveBtn, (!form.title.trim() || !form.url.trim()) && styles.modalSaveBtnDisabled]}
                >
                  <Text style={styles.modalSaveBtnText}>Save</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setShowModal(false)} style={styles.modalCancelBtn}>
                  <Text style={styles.modalCancelBtnText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.bgSurface,
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
    borderRadius: radii.sm,
  },
  addBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  loader: {
    marginTop: 20,
  },
  grid: {
    padding: spacing.md,
  },
  card: {
    width: CARD_WIDTH,
    backgroundColor: colors.bgSurface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.xs,
  },
  aiBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: colors.accentLight,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  aiBadgeText: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: '700',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: 2,
    marginRight: 24,
  },
  cardTitleBtn: {
    flex: 1,
  },
  cardTitle: {
    color: colors.accent,
    fontWeight: '600',
    fontSize: 14,
  },
  cardDesc: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  cardUrl: {
    color: colors.textMuted,
    fontSize: 11,
  },
  removeBtn: {
    alignSelf: 'flex-end',
    marginTop: spacing.xs,
  },
  removeBtnText: {
    color: colors.red,
    fontSize: 12,
  },
  emptyText: {
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: 40,
    paddingHorizontal: spacing.lg,
    fontSize: 14,
    lineHeight: 22,
  },
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.bgSurface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.lg,
    paddingBottom: 40,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  modalInput: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    color: colors.textPrimary,
    fontSize: 15,
    marginBottom: spacing.sm,
  },
  modalActions: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  modalSaveBtn: {
    backgroundColor: colors.accent,
    borderRadius: radii.sm,
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalSaveBtnDisabled: {
    backgroundColor: colors.bgElevated,
  },
  modalSaveBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 15,
  },
  modalCancelBtn: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.sm,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalCancelBtnText: {
    color: colors.textSecondary,
    fontSize: 15,
  },
})
