import React, { useEffect, useState, useCallback } from 'react'
import {
  View, Text, TextInput, FlatList, TouchableOpacity,
  StyleSheet, Alert, Modal, Switch, Platform, ActivityIndicator,
  ScrollView,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import DateTimePicker from '@react-native-community/datetimepicker'
import { useCalendar } from '../hooks/useCalendar'
import { CalendarEvent } from '../types'
import { colors, radii, spacing } from '../theme'

function toDateString(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function formatDate(s: string) {
  return new Date(s + 'T00:00:00').toLocaleDateString(undefined, {
    weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
  })
}

interface FormState {
  title: string
  description: string
  start_date: string
  end_date: string
  all_day: boolean
}

const emptyForm: FormState = { title: '', description: '', start_date: '', end_date: '', all_day: true }

interface DatePickerField { field: 'start_date' | 'end_date'; value: Date }

export default function CalendarScreen() {
  const { events, loading, load, create, update, remove } = useCalendar()
  const [showModal, setShowModal] = useState(false)
  const [editTarget, setEditTarget] = useState<CalendarEvent | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [datePicker, setDatePicker] = useState<DatePickerField | null>(null)

  useEffect(() => { load() }, [])

  const openCreate = useCallback(() => {
    setForm(emptyForm)
    setEditTarget(null)
    setShowModal(true)
  }, [])

  const openEdit = useCallback((ev: CalendarEvent) => {
    setForm({
      title: ev.title,
      description: ev.description,
      start_date: ev.start_date,
      end_date: ev.end_date ?? '',
      all_day: ev.all_day,
    })
    setEditTarget(ev)
    setShowModal(true)
  }, [])

  const handleSave = useCallback(async () => {
    if (!form.title.trim() || !form.start_date) return
    if (editTarget) {
      await update(editTarget.id, {
        title: form.title, description: form.description,
        start_date: form.start_date, end_date: form.end_date || null, all_day: form.all_day,
      })
    } else {
      await create({
        title: form.title, description: form.description,
        start_date: form.start_date, end_date: form.end_date || undefined, all_day: form.all_day,
      })
    }
    setShowModal(false)
  }, [form, editTarget, create, update])

  const handleDelete = useCallback((ev: CalendarEvent) => {
    Alert.alert('Delete Event', `Delete "${ev.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove(ev.id) },
    ])
  }, [remove])

  // Group events by month
  const byMonth: Record<string, CalendarEvent[]> = {}
  for (const ev of events) {
    const month = ev.start_date.slice(0, 7)
    if (!byMonth[month]) byMonth[month] = []
    byMonth[month].push(ev)
  }

  type ListItem =
    | { type: 'month_header'; id: string; label: string }
    | { type: 'event'; id: string; event: CalendarEvent }
    | { type: 'empty'; id: string }

  const listData: ListItem[] = []
  if (!loading && events.length === 0) {
    listData.push({ type: 'empty', id: 'empty' })
  } else {
    for (const [month, evs] of Object.entries(byMonth)) {
      listData.push({
        type: 'month_header', id: `month_${month}`,
        label: new Date(month + '-01').toLocaleDateString(undefined, { year: 'numeric', month: 'long' }),
      })
      for (const ev of evs) {
        listData.push({ type: 'event', id: ev.id, event: ev })
      }
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.pageTitle}>Calendar</Text>
        <TouchableOpacity onPress={openCreate} style={styles.addBtn}>
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.addBtnText}>Add Event</Text>
        </TouchableOpacity>
      </View>

      {loading && <ActivityIndicator color={colors.accent} style={styles.loader} />}

      <FlatList
        data={listData}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          if (item.type === 'empty') {
            return <Text style={styles.emptyText}>No events yet. Add one above.</Text>
          }
          if (item.type === 'month_header') {
            return <Text style={styles.monthLabel}>{item.label}</Text>
          }
          const ev = item.event
          return (
            <View style={styles.eventRow}>
              <View style={styles.dateBadge}>
                <Text style={styles.dateBadgeText}>{ev.start_date.slice(5)}</Text>
              </View>
              <View style={styles.eventInfo}>
                <Text style={styles.eventTitle}>{ev.title}</Text>
                {ev.description ? (
                  <Text style={styles.eventDesc} numberOfLines={2}>{ev.description}</Text>
                ) : null}
                <Text style={styles.eventDates}>
                  {formatDate(ev.start_date)}{ev.end_date ? ` → ${formatDate(ev.end_date)}` : ''}
                </Text>
              </View>
              <View style={styles.eventActions}>
                <TouchableOpacity onPress={() => openEdit(ev)} style={styles.actionBtn}>
                  <Ionicons name="pencil" size={16} color={colors.textSecondary} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDelete(ev)} style={styles.actionBtn}>
                  <Ionicons name="close" size={16} color={colors.red} />
                </TouchableOpacity>
              </View>
            </View>
          )
        }}
      />

      {/* Event form modal */}
      <Modal visible={showModal} transparent animationType="slide" onRequestClose={() => setShowModal(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowModal(false)}>
          <TouchableOpacity activeOpacity={1} style={styles.modalSheet}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.modalTitle}>{editTarget ? 'Edit Event' : 'New Event'}</Text>

              <TextInput
                style={styles.modalInput}
                value={form.title}
                onChangeText={(v) => setForm({ ...form, title: v })}
                placeholder="Event title *"
                placeholderTextColor={colors.textMuted}
              />

              <TextInput
                style={[styles.modalInput, { height: 72 }]}
                value={form.description}
                onChangeText={(v) => setForm({ ...form, description: v })}
                placeholder="Description (optional)"
                placeholderTextColor={colors.textMuted}
                multiline
                textAlignVertical="top"
              />

              {/* Start date */}
              <Text style={styles.fieldLabel}>Start date *</Text>
              <TouchableOpacity
                style={styles.dateField}
                onPress={() => setDatePicker({ field: 'start_date', value: form.start_date ? new Date(form.start_date + 'T00:00:00') : new Date() })}
              >
                <Text style={[styles.dateFieldText, !form.start_date && { color: colors.textMuted }]}>
                  {form.start_date || 'Select date'}
                </Text>
                <Ionicons name="calendar-outline" size={16} color={colors.textMuted} />
              </TouchableOpacity>

              {/* End date */}
              <Text style={styles.fieldLabel}>End date</Text>
              <TouchableOpacity
                style={styles.dateField}
                onPress={() => setDatePicker({ field: 'end_date', value: form.end_date ? new Date(form.end_date + 'T00:00:00') : new Date() })}
              >
                <Text style={[styles.dateFieldText, !form.end_date && { color: colors.textMuted }]}>
                  {form.end_date || 'Select date (optional)'}
                </Text>
                <Ionicons name="calendar-outline" size={16} color={colors.textMuted} />
              </TouchableOpacity>

              {/* All day toggle */}
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>All day</Text>
                <Switch
                  value={form.all_day}
                  onValueChange={(v) => setForm({ ...form, all_day: v })}
                  trackColor={{ true: colors.accent }}
                  thumbColor="#fff"
                />
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  onPress={handleSave}
                  disabled={!form.title.trim() || !form.start_date}
                  style={[styles.modalSaveBtn, (!form.title.trim() || !form.start_date) && styles.modalSaveBtnDisabled]}
                >
                  <Text style={styles.modalSaveBtnText}>{editTarget ? 'Save Changes' : 'Create Event'}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setShowModal(false)} style={styles.modalCancelBtn}>
                  <Text style={styles.modalCancelBtnText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* DateTimePicker (shown inline on iOS, dialog on Android) */}
      {datePicker && (
        <DateTimePicker
          value={datePicker.value}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(event, date) => {
            if (event.type === 'dismissed' || !date) {
              setDatePicker(null)
              return
            }
            setForm((f) => ({ ...f, [datePicker.field]: toDateString(date) }))
            setDatePicker(null)
          }}
        />
      )}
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
  list: {
    padding: spacing.md,
  },
  loader: {
    marginTop: 20,
  },
  emptyText: {
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: 40,
    fontSize: 14,
  },
  monthLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    backgroundColor: colors.bgSurface,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  dateBadge: {
    minWidth: 52,
    backgroundColor: colors.accentLight,
    borderRadius: radii.sm,
    paddingVertical: 6,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  dateBadgeText: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: '600',
  },
  eventInfo: {
    flex: 1,
    gap: 3,
  },
  eventTitle: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '500',
  },
  eventDesc: {
    color: colors.textMuted,
    fontSize: 12,
  },
  eventDates: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  eventActions: {
    flexDirection: 'row',
    gap: 4,
  },
  actionBtn: {
    padding: 6,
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
    paddingVertical: 10,
    color: colors.textPrimary,
    fontSize: 15,
    marginBottom: spacing.sm,
  },
  fieldLabel: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 4,
    marginTop: spacing.xs,
  },
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bgElevated,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    marginBottom: spacing.sm,
  },
  dateFieldText: {
    color: colors.textPrimary,
    fontSize: 15,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  toggleLabel: {
    color: colors.textPrimary,
    fontSize: 15,
  },
  modalActions: {
    gap: spacing.sm,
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
