import { useEffect, useState } from 'react'
import { useWebsites } from '../../hooks/useWebsites'

export default function WebsitesView() {
  const { websites, loading, load, create, remove } = useWebsites()
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ title: '', url: '', description: '' })

  useEffect(() => { load() }, [])

  const handleSave = async () => {
    if (!form.title.trim() || !form.url.trim()) return
    const url = form.url.startsWith('http') ? form.url : `https://${form.url}`
    await create({ ...form, url })
    setForm({ title: '', url: '', description: '' })
    setShowForm(false)
  }

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: 24 }}>
      <div style={{ maxWidth: 800, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 style={{ fontSize: 20, fontWeight: 600 }}>Websites</h1>
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ Add Website</button>
        </div>

        {loading && <div style={{ color: 'var(--text-muted)' }}>Loading…</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
          {websites.map((site) => (
            <div key={site.id} style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              position: 'relative',
            }}>
              {site.ai_created && (
                <span className="ai-badge" style={{ position: 'absolute', top: 12, right: 12 }}>AI</span>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img
                  src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(site.url)}&sz=32`}
                  alt=""
                  width={20}
                  height={20}
                  style={{ borderRadius: 4 }}
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                />
                <a
                  href={site.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontWeight: 600, color: 'var(--accent)', textDecoration: 'none', fontSize: 14 }}
                >
                  {site.title}
                </a>
              </div>
              {site.description && (
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{site.description}</div>
              )}
              <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {site.url}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                <button
                  className="btn btn-ghost"
                  onClick={() => remove(site.id)}
                  style={{ padding: '3px 8px', fontSize: 11, color: 'var(--red)' }}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>

        {!loading && websites.length === 0 && (
          <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '40px 0' }}>
            No websites saved yet. The AI will auto-save URLs mentioned in chat.
          </div>
        )}
      </div>

      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Add Website</h2>
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Title *"
            />
            <input
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="URL * (e.g. https://example.com)"
            />
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Description (optional)"
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" onClick={handleSave} disabled={!form.title || !form.url}>
                Save
              </button>
              <button className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
