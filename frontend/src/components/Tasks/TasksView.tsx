import { useEffect, useState } from 'react'
import { useTasks } from '../../hooks/useTasks'

export default function TasksView() {
  const { tasks, loading, load, create, update, remove } = useTasks()
  const [newTask, setNewTask] = useState('')

  useEffect(() => { load() }, [])

  const handleAdd = async () => {
    const text = newTask.trim()
    if (!text) return
    setNewTask('')
    await create(text)
  }

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleAdd()
  }

  const pending = tasks.filter((t) => !t.completed)
  const done = tasks.filter((t) => t.completed)

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: 24 }}>
      <div style={{ maxWidth: 640, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 style={{ fontSize: 20, fontWeight: 600 }}>Tasks</h1>
          <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            {pending.length} pending · {done.length} done
          </span>
        </div>

        {/* Add task */}
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            onKeyDown={handleKey}
            placeholder="Add a task…"
            style={{ flex: 1 }}
          />
          <button className="btn btn-primary" onClick={handleAdd} disabled={!newTask.trim()}>Add</button>
        </div>

        {loading && <div style={{ color: 'var(--text-muted)' }}>Loading…</div>}

        {/* Pending tasks */}
        {pending.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pending.map((task) => (
              <div key={task.id} style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '12px 16px',
                background: 'var(--bg-surface)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border)',
              }}>
                <input
                  type="checkbox"
                  checked={false}
                  onChange={() => update(task.id, { completed: true })}
                  style={{ width: 18, height: 18, accentColor: 'var(--accent)', cursor: 'pointer' }}
                />
                <span style={{ flex: 1 }}>{task.content}</span>
                <button
                  className="btn btn-ghost"
                  onClick={() => remove(task.id)}
                  style={{ padding: '4px 8px', fontSize: 12, color: 'var(--red)' }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Done tasks */}
        {done.length > 0 && (
          <>
            <div style={{ color: 'var(--text-muted)', fontSize: 12, fontWeight: 500, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              Completed
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {done.map((task) => (
                <div key={task.id} style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '12px 16px',
                  background: 'var(--bg-surface)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                  opacity: 0.6,
                }}>
                  <input
                    type="checkbox"
                    checked={true}
                    onChange={() => update(task.id, { completed: false })}
                    style={{ width: 18, height: 18, accentColor: 'var(--accent)', cursor: 'pointer' }}
                  />
                  <span style={{ flex: 1, textDecoration: 'line-through', color: 'var(--text-muted)' }}>{task.content}</span>
                  <button
                    className="btn btn-ghost"
                    onClick={() => remove(task.id)}
                    style={{ padding: '4px 8px', fontSize: 12, color: 'var(--red)' }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {!loading && tasks.length === 0 && (
          <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '40px 0' }}>
            No tasks yet. Add one above.
          </div>
        )}
      </div>
    </div>
  )
}
