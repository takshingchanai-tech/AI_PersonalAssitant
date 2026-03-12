import { useCallback } from 'react'
import { useCalendarStore } from '../store/calendarStore'
import * as api from '../api'

export function useCalendar() {
  const store = useCalendarStore()

  const load = useCallback(async (upcoming?: number) => {
    store.setLoading(true)
    try {
      const events = await api.getEvents(upcoming)
      store.setEvents(events)
    } finally {
      store.setLoading(false)
    }
  }, [store])

  const create = useCallback(async (data: {
    title: string; description?: string; start_date: string;
    end_date?: string | null; all_day?: boolean
  }) => {
    const event = await api.createEvent(data)
    store.addEvent(event)
    return event
  }, [store])

  const update = useCallback(async (id: string, data: Partial<{
    title: string; description: string; start_date: string;
    end_date: string | null; all_day: boolean
  }>) => {
    const event = await api.updateEvent(id, data)
    store.updateEvent(event)
    return event
  }, [store])

  const remove = useCallback(async (id: string) => {
    await api.deleteEvent(id)
    store.removeEvent(id)
  }, [store])

  return { events: store.events, loading: store.loading, load, create, update, remove }
}
