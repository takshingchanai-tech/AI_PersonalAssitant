import { create } from 'zustand'
import { Note } from '../types'

interface NotesStore {
  notes: Note[]
  loading: boolean
  setNotes: (n: Note[]) => void
  addNote: (n: Note) => void
  updateNote: (n: Note) => void
  removeNote: (id: string) => void
  setLoading: (v: boolean) => void
}

export const useNotesStore = create<NotesStore>((set) => ({
  notes: [],
  loading: false,
  setNotes: (notes) => set({ notes }),
  addNote: (note) => set((s) => ({ notes: [note, ...s.notes] })),
  updateNote: (note) =>
    set((s) => ({ notes: s.notes.map((n) => (n.id === note.id ? note : n)) })),
  removeNote: (id) => set((s) => ({ notes: s.notes.filter((n) => n.id !== id) })),
  setLoading: (loading) => set({ loading }),
}))
