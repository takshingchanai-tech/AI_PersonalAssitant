import { useEffect, useState } from 'react'
import { useCalendar } from '../../hooks/useCalendar'
import { CalendarEvent } from '../../types'

function formatDate(d: string) {
  return new Date(d + 'T00:00:00').toLocaleDateString(undefined, {
    weekday: 'short', year: 'numeric', month: 'short', day: 'numeric'
  })
}

export default function CalendarView() {
  const { events, loading, load, create, update, remove } = useCalendar()
  const [showForm, setShowForm] = useState(false)
  const [editTarget, setEditTarget] = useState<CalendarEvent | null>(null)
  const [form, setForm] = useState({ title: '', description: '', start_date: '', end_date: '', all_day: true })

  useEffect(() => { load() }, [])

  const resetForm = () => setForm({ title: '', description: '', start_date: '', end_date: '', all_day: true })

  const openCreate = () => {
    resetForm()
    setEditTarget(null)
    setShowForm(true)
  }

  const openEdit = (ev: CalendarEvent) => {
    setForm({
      title: ev.title,
      description: ev.description,
      start_date: ev.start_date,
      end_date: ev.end_date ?? '',
      all_day: ev.all_day,
    })
    setEditTarget(ev)
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!form.title.trim() || !form.start_date) return
    if (editTarget) {
      await update(editTarget.id, {
        title: form.title, description: form.description,
        start_date: form.start_date, end_date: form.end_date || null, all_day: form.all_day,
      })
    } else {
      await create({
        title: form.title, description: form.description,
        start_date: form.start_date, end_date: form.end_date || undefined, all_day: form.all_day,
      })
    }
    setShowForm(false)
    resetForm()
  }

  // Group by month
  const byMonth: Record<string, CalendarEvent[]> = {}
  for (const ev of events) {
    const month = ev.start_date.slice(0, 7)
    if (!byMonth[month]) byMonth[month] = []
    byMonth[month].push(ev)
  }

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: 24 }}>
      <div style={{ maxWidth: 700, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 style={{ fontSize: 20, fontWeight: 600 }}>Calendar</h1>
          <button className="btn btn-primary" onClick={openCreate}>+ Add Event</button>
        </div>

        {loading && <div style={{ color: 'var(--text-muted)' }}>Loading…</div>}

        {!loading && events.length === 0 && (
          <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '40px 0' }}>
            No events yet. Add one above.
          </div>
        )}

        {Object.entries(byMonth).map(([month, evs]) => (
          <div key={month}>
            <div style={{
              color: 'var(--text-muted)', fontSize: 12, fontWeight: 600,
              textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10,
            }}>
              {new Date(month + '-01').toLocaleDateString(undefined, { year: 'numeric', month: 'long' })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {evs.map((ev) => (
                <div key={ev.id} style={{
                  display: 'flex', alignItems: 'flex-start', gap: 16,
                  padding: '14px 16px',
                  background: 'var(--bg-surface)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                }}>
                  <div style={{
                    minWidth: 52, fontSize: 11, fontWeight: 600,
                    color: 'var(--accent)', background: 'var(--accent-light)',
                    borderRadius: 6, padding: '6px 8px', textAlign: 'center',
                  }}>
                    {ev.start_date.slice(5)}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 500 }}>{ev.title}</div>
                    {ev.description && (
                      <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>{ev.description}</div>
                    )}
                    <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 4 }}>
                      {formatDate(ev.start_date)}{ev.end_date && ` → ${formatDate(ev.end_date)}`}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-ghost" onClick={() => openEdit(ev)} style={{ padding: '4px 8px', fontSize: 12 }}>Edit</button>
                    <button
                      className="btn btn-ghost"
                      onClick={() => remove(ev.id)}
                      style={{ padding: '4px 8px', fontSize: 12, color: 'var(--red)' }}
                    >✕</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{editTarget ? 'Edit Event' : 'New Event'}</h2>
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Event title *"
            />
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Description (optional)"
              rows={2}
            />
            <div style={{ display: 'flex', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Start date *</label>
                <input
                  type="date"
                  value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                />
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>End date</label>
                <input
                  type="date"
                  value={form.end_date}
                  onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                />
              </div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={form.all_day}
                onChange={(e) => setForm({ ...form, all_day: e.target.checked })}
                style={{ width: 'auto' }}
              />
              All day
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" onClick={handleSave} disabled={!form.title || !form.start_date}>
                {editTarget ? 'Save Changes' : 'Create Event'}
              </button>
              <button className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
