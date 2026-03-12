import { useEffect, useState } from 'react'
import { useNotes } from '../../hooks/useNotes'
import { Note } from '../../types'

export default function NotesView() {
  const { notes, loading, load, create, update, remove } = useNotes()
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Note | null>(null)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ title: '', content: '' })
  const [creating, setCreating] = useState(false)

  useEffect(() => { load() }, [])

  const handleSearch = (q: string) => {
    setSearch(q)
    load(q || undefined)
  }

  const openCreate = () => {
    setForm({ title: '', content: '' })
    setCreating(true)
    setEditing(false)
    setSelected(null)
  }

  const openEdit = (note: Note) => {
    setForm({ title: note.title, content: note.content })
    setSelected(note)
    setEditing(true)
    setCreating(false)
  }

  const saveCreate = async () => {
    if (!form.title.trim() && !form.content.trim()) return
    await create({ title: form.title || 'Untitled', content: form.content })
    setCreating(false)
  }

  const saveEdit = async () => {
    if (!selected) return
    await update(selected.id, { title: form.title, content: form.content })
    setEditing(false)
    setSelected(null)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this note?')) return
    await remove(id)
    if (selected?.id === id) setSelected(null)
  }

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      {/* Sidebar */}
      <div style={{
        width: 280, borderRight: '1px solid var(--border)',
        display: 'flex', flexDirection: 'column', background: 'var(--bg-surface)',
      }}>
        <div style={{ padding: 16, borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: 15, fontWeight: 600 }}>Notes</h2>
            <button className="btn btn-primary" onClick={openCreate} style={{ padding: '5px 12px', fontSize: 12 }}>+ New</button>
          </div>
          <input
            value={search}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Search notes…"
          />
        </div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {loading && <div style={{ padding: 16, color: 'var(--text-muted)' }}>Loading…</div>}
          {notes.map((note) => (
            <div
              key={note.id}
              onClick={() => { setSelected(note); setEditing(false); setCreating(false) }}
              style={{
                padding: '12px 16px',
                borderBottom: '1px solid var(--border)',
                cursor: 'pointer',
                background: selected?.id === note.id ? 'var(--accent-light)' : 'transparent',
                transition: 'background 0.15s',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 500, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {note.pinned ? '📌 ' : ''}{note.title}
                </span>
                {note.ai_created && <span className="ai-badge">AI</span>}
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 2 }}>
                {new Date(note.updated_at).toLocaleDateString()}
              </div>
            </div>
          ))}
          {!loading && notes.length === 0 && (
            <div style={{ padding: 16, color: 'var(--text-muted)', fontSize: 13 }}>No notes yet.</div>
          )}
        </div>
      </div>

      {/* Main area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {(creating || editing) ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 24, gap: 12 }}>
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Title"
              style={{ fontSize: 18, fontWeight: 600, background: 'transparent', border: 'none', borderBottom: '1px solid var(--border)', borderRadius: 0, padding: '8px 0' }}
            />
            <textarea
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              placeholder="Write your note…"
              style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', resize: 'none', fontSize: 14, lineHeight: 1.7 }}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" onClick={creating ? saveCreate : saveEdit}>Save</button>
              <button className="btn btn-ghost" onClick={() => { setCreating(false); setEditing(false) }}>Cancel</button>
            </div>
          </div>
        ) : selected ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 24, gap: 12, overflow: 'hidden' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <h2 style={{ fontSize: 20, fontWeight: 600 }}>{selected.title}</h2>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-ghost" onClick={() => openEdit(selected)}>Edit</button>
                <button className="btn btn-danger" onClick={() => handleDelete(selected.id)}>Delete</button>
              </div>
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
              Updated {new Date(selected.updated_at).toLocaleString()}
            </div>
            <div style={{ flex: 1, overflowY: 'auto', whiteSpace: 'pre-wrap', lineHeight: 1.7, color: 'var(--text-secondary)' }}>
              {selected.content || <span style={{ color: 'var(--text-muted)' }}>Empty note.</span>}
            </div>
          </div>
        ) : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
            Select a note or create a new one.
          </div>
        )}
      </div>
    </div>
  )
}
