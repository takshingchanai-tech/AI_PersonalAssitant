import { useCallback } from 'react'
import { useNotesStore } from '../store/notesStore'
import * as api from '../api'

export function useNotes() {
  const store = useNotesStore()

  const load = useCallback(async (q?: string) => {
    store.setLoading(true)
    try {
      const notes = await api.getNotes(q)
      store.setNotes(notes)
    } finally {
      store.setLoading(false)
    }
  }, [store])

  const create = useCallback(async (data: { title?: string; content?: string; tags?: string[] }) => {
    const note = await api.createNote(data)
    store.addNote(note)
    return note
  }, [store])

  const update = useCallback(async (id: string, data: Partial<{ title: string; content: string; tags: string[]; pinned: boolean }>) => {
    const note = await api.updateNote(id, data)
    store.updateNote(note)
    return note
  }, [store])

  const remove = useCallback(async (id: string) => {
    await api.deleteNote(id)
    store.removeNote(id)
  }, [store])

  return { notes: store.notes, loading: store.loading, load, create, update, remove }
}
