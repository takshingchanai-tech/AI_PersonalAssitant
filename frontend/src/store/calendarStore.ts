import { create } from 'zustand'
import { CalendarEvent } from '../types'

interface CalendarStore {
  events: CalendarEvent[]
  loading: boolean
  setEvents: (e: CalendarEvent[]) => void
  addEvent: (e: CalendarEvent) => void
  updateEvent: (e: CalendarEvent) => void
  removeEvent: (id: string) => void
  setLoading: (v: boolean) => void
}

export const useCalendarStore = create<CalendarStore>((set) => ({
  events: [],
  loading: false,
  setEvents: (events) => set({ events }),
  addEvent: (event) => set((s) => ({ events: [...s.events, event] })),
  updateEvent: (event) =>
    set((s) => ({ events: s.events.map((e) => (e.id === event.id ? event : e)) })),
  removeEvent: (id) => set((s) => ({ events: s.events.filter((e) => e.id !== id) })),
  setLoading: (loading) => set({ loading }),
}))
