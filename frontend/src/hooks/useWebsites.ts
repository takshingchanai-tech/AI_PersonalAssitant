import { useCallback } from 'react'
import { useWebsitesStore } from '../store/websitesStore'
import * as api from '../api'

export function useWebsites() {
  const store = useWebsitesStore()

  const load = useCallback(async () => {
    store.setLoading(true)
    try {
      const websites = await api.getWebsites()
      store.setWebsites(websites)
    } finally {
      store.setLoading(false)
    }
  }, [store])

  const create = useCallback(async (data: { title: string; url: string; description?: string; tags?: string[] }) => {
    const w = await api.createWebsite(data)
    store.addWebsite(w)
    return w
  }, [store])

  const remove = useCallback(async (id: string) => {
    await api.deleteWebsite(id)
    store.removeWebsite(id)
  }, [store])

  return { websites: store.websites, loading: store.loading, load, create, remove }
}
