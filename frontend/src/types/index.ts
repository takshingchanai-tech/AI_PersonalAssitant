export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
}

export interface AutoSaved {
  events: Array<{ id: string; title: string }>
  notes: Array<{ id: string; title: string }>
  websites: Array<{ id: string; title: string }>
}

export interface Note {
  id: string
  title: string
  content: string
  tags: string[]
  pinned: boolean
  ai_created: boolean
  created_at: string
  updated_at: string
}

export interface Task {
  id: string
  content: string
  completed: boolean
  created_at: string
  updated_at: string
}

export interface CalendarEvent {
  id: string
  title: string
  description: string
  start_date: string
  end_date: string | null
  all_day: boolean
  created_at: string
  updated_at: string
}

export interface Website {
  id: string
  title: string
  url: string
  description: string
  tags: string[]
  ai_created: boolean
  created_at: string
  updated_at: string
}

export type View = 'chat' | 'notes' | 'tasks' | 'calendar' | 'websites'
