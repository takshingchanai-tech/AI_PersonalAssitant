import { create } from 'zustand'
import { Website } from '../types'

interface WebsitesStore {
  websites: Website[]
  loading: boolean
  setWebsites: (w: Website[]) => void
  addWebsite: (w: Website) => void
  removeWebsite: (id: string) => void
  setLoading: (v: boolean) => void
}

export const useWebsitesStore = create<WebsitesStore>((set) => ({
  websites: [],
  loading: false,
  setWebsites: (websites) => set({ websites }),
  addWebsite: (w) => set((s) => ({ websites: [w, ...s.websites] })),
  removeWebsite: (id) => set((s) => ({ websites: s.websites.filter((w) => w.id !== id) })),
  setLoading: (loading) => set({ loading }),
}))
