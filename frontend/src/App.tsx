import { useState } from 'react'
import { View } from './types'
import ChatView from './components/Chat/ChatView'
import NotesView from './components/Notes/NotesView'
import TasksView from './components/Tasks/TasksView'
import CalendarView from './components/Calendar/CalendarView'
import WebsitesView from './components/Websites/WebsitesView'

const NAV_ITEMS: { view: View; label: string; icon: string }[] = [
  { view: 'chat', label: 'Chat', icon: '💬' },
  { view: 'notes', label: 'Notes', icon: '📝' },
  { view: 'tasks', label: 'Tasks', icon: '✅' },
  { view: 'calendar', label: 'Calendar', icon: '📅' },
  { view: 'websites', label: 'Websites', icon: '🌐' },
]

export default function App() {
  const [view, setView] = useState<View>('chat')

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      {/* Sidebar */}
      <nav style={{
        width: 200,
        background: 'var(--bg-surface)',
        borderRight: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        padding: '20px 0',
        flexShrink: 0,
      }}>
        <div style={{ padding: '0 20px 20px', borderBottom: '1px solid var(--border)', marginBottom: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>AI Agent</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Combined</div>
        </div>
        {NAV_ITEMS.map(({ view: v, label, icon }) => (
          <button
            key={v}
            onClick={() => setView(v)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 20px',
              fontSize: 14,
              fontWeight: view === v ? 600 : 400,
              color: view === v ? 'var(--text-primary)' : 'var(--text-secondary)',
              background: view === v ? 'var(--accent-light)' : 'transparent',
              borderLeft: view === v ? '3px solid var(--accent)' : '3px solid transparent',
              transition: 'all 0.15s',
              textAlign: 'left',
              width: '100%',
            }}
          >
            <span>{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* Main content */}
      <main style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {view === 'chat' && <ChatView />}
        {view === 'notes' && <NotesView />}
        {view === 'tasks' && <TasksView />}
        {view === 'calendar' && <CalendarView />}
        {view === 'websites' && <WebsitesView />}
      </main>
    </div>
  )
}
