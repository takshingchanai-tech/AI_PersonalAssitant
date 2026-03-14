import { BACKEND_URL } from '../config'

const BASE = BACKEND_URL

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    throw new Error(`${res.status}: ${text}`)
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

// ---------- Notes ----------
export const getNotes = (q?: string) =>
  request<any[]>(`/notes${q ? `?q=${encodeURIComponent(q)}` : ''}`)

export const createNote = (data: { title?: string; content?: string; tags?: string[] }) =>
  request<any>('/notes', { method: 'POST', body: JSON.stringify(data) })

export const updateNote = (id: string, data: Partial<{ title: string; content: string; tags: string[]; pinned: boolean }>) =>
  request<any>(`/notes/${id}`, { method: 'PUT', body: JSON.stringify(data) })

export const deleteNote = (id: string) =>
  request<void>(`/notes/${id}`, { method: 'DELETE' })

// ---------- Tasks ----------
export const getTasks = () => request<any[]>('/tasks')

export const createTask = (content: string) =>
  request<any>('/tasks', { method: 'POST', body: JSON.stringify({ content }) })

export const updateTask = (id: string, data: { content?: string; completed?: boolean }) =>
  request<any>(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(data) })

export const deleteTask = (id: string) =>
  request<void>(`/tasks/${id}`, { method: 'DELETE' })

// ---------- Calendar ----------
export const getEvents = (upcoming?: number) =>
  request<any[]>(`/calendar${upcoming !== undefined ? `?upcoming=${upcoming}` : ''}`)

export const createEvent = (data: {
  title: string; description?: string; start_date: string;
  end_date?: string | null; all_day?: boolean
}) => request<any>('/calendar', { method: 'POST', body: JSON.stringify(data) })

export const updateEvent = (id: string, data: Partial<{
  title: string; description: string; start_date: string;
  end_date: string | null; all_day: boolean
}>) => request<any>(`/calendar/${id}`, { method: 'PUT', body: JSON.stringify(data) })

export const deleteEvent = (id: string) =>
  request<void>(`/calendar/${id}`, { method: 'DELETE' })

// ---------- Websites ----------
export const getWebsites = () => request<any[]>('/websites')

export const createWebsite = (data: { title: string; url: string; description?: string; tags?: string[] }) =>
  request<any>('/websites', { method: 'POST', body: JSON.stringify(data) })

export const deleteWebsite = (id: string) =>
  request<void>(`/websites/${id}`, { method: 'DELETE' })

// ---------- Chat ----------
export const endConversation = () =>
  request<any>('/chat/end', { method: 'POST' })
