import React, { useEffect, useState, useCallback } from 'react'
import {
  View, Text, TextInput, FlatList, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useTasks } from '../hooks/useTasks'
import { Task } from '../types'
import { colors, radii, spacing } from '../theme'

export default function TasksScreen() {
  const { tasks, loading, load, create, update, remove } = useTasks()
  const [newTask, setNewTask] = useState('')
  const [adding, setAdding] = useState(false)

  useEffect(() => { load() }, [])

  const handleAdd = useCallback(async () => {
    const text = newTask.trim()
    if (!text) return
    setAdding(true)
    setNewTask('')
    try {
      await create(text)
    } finally {
      setAdding(false)
    }
  }, [newTask, create])

  const handleDelete = useCallback((task: Task) => {
    Alert.alert('Delete Task', `Delete "${task.content}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove(task.id) },
    ])
  }, [remove])

  const pending = tasks.filter((t) => !t.completed)
  const done = tasks.filter((t) => t.completed)

  const renderTask = ({ item }: { item: Task }) => (
    <View style={[styles.taskRow, item.completed && styles.taskRowDone]}>
      <TouchableOpacity
        onPress={() => update(item.id, { completed: !item.completed })}
        style={styles.checkbox}
      >
        <Ionicons
          name={item.completed ? 'checkbox' : 'square-outline'}
          size={22}
          color={item.completed ? colors.accent : colors.textMuted}
        />
      </TouchableOpacity>
      <Text style={[styles.taskText, item.completed && styles.taskTextDone]} numberOfLines={2}>
        {item.content}
      </Text>
      <TouchableOpacity onPress={() => handleDelete(item)} style={styles.deleteBtn}>
        <Ionicons name="close" size={18} color={colors.red} />
      </TouchableOpacity>
    </View>
  )

  type ListItem =
    | { type: 'header_pending'; id: string; count: number; doneCount: number }
    | { type: 'task'; id: string; task: Task }
    | { type: 'section_done'; id: string }
    | { type: 'empty'; id: string }

  const listData: ListItem[] = []
  listData.push({ type: 'header_pending', id: 'h', count: pending.length, doneCount: done.length })
  if (tasks.length === 0 && !loading) {
    listData.push({ type: 'empty', id: 'empty' })
  } else {
    for (const t of pending) listData.push({ type: 'task', id: t.id, task: t })
    if (done.length > 0) {
      listData.push({ type: 'section_done', id: 'done_header' })
      for (const t of done) listData.push({ type: 'task', id: t.id, task: t })
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FlatList
        data={listData}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          if (item.type === 'header_pending') {
            return (
              <View style={styles.pageHeader}>
                <Text style={styles.pageTitle}>Tasks</Text>
                <Text style={styles.pageSubtitle}>
                  {item.count} pending · {item.doneCount} done
                </Text>
              </View>
            )
          }
          if (item.type === 'section_done') {
            return <Text style={styles.sectionLabel}>Completed</Text>
          }
          if (item.type === 'empty') {
            return (
              <Text style={styles.emptyText}>No tasks yet. Add one above.</Text>
            )
          }
          return renderTask({ item: (item as any).task })
        }}
        ListHeaderComponent={
          <View style={styles.addRow}>
            <TextInput
              style={styles.addInput}
              value={newTask}
              onChangeText={setNewTask}
              placeholder="Add a task…"
              placeholderTextColor={colors.textMuted}
              returnKeyType="done"
              onSubmitEditing={handleAdd}
              blurOnSubmit={false}
            />
            <TouchableOpacity
              onPress={handleAdd}
              disabled={!newTask.trim() || adding}
              style={[styles.addBtn, (!newTask.trim() || adding) && styles.addBtnDisabled]}
            >
              {adding
                ? <ActivityIndicator size="small" color="#fff" />
                : <Text style={styles.addBtnText}>Add</Text>
              }
            </TouchableOpacity>
          </View>
        }
      />
      {loading && (
        <ActivityIndicator style={styles.loader} color={colors.accent} />
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  list: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg,
  },
  pageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  pageSubtitle: {
    fontSize: 13,
    color: colors.textMuted,
  },
  addRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  addInput: {
    flex: 1,
    height: 44,
    backgroundColor: colors.bgSurface,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
    fontSize: 15,
    borderWidth: 1,
    borderColor: colors.border,
  },
  addBtn: {
    paddingHorizontal: spacing.md,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnDisabled: {
    backgroundColor: colors.bgElevated,
  },
  addBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginVertical: spacing.sm,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.bgSurface,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    marginBottom: spacing.sm,
  },
  taskRowDone: {
    opacity: 0.6,
  },
  checkbox: {
    padding: 2,
  },
  taskText: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 20,
  },
  taskTextDone: {
    textDecorationLine: 'line-through',
    color: colors.textMuted,
  },
  deleteBtn: {
    padding: 4,
  },
  emptyText: {
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: 40,
    fontSize: 14,
  },
  loader: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
  },
})
