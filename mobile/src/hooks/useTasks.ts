import { useCallback } from 'react'
import { useTasksStore } from '../store/tasksStore'
import * as api from '../api'

export function useTasks() {
  const store = useTasksStore()

  const load = useCallback(async () => {
    store.setLoading(true)
    try {
      const tasks = await api.getTasks()
      store.setTasks(tasks)
    } finally {
      store.setLoading(false)
    }
  }, [store])

  const create = useCallback(async (content: string) => {
    const task = await api.createTask(content)
    store.addTask(task)
    return task
  }, [store])

  const update = useCallback(async (id: string, data: { content?: string; completed?: boolean }) => {
    const task = await api.updateTask(id, data)
    store.updateTask(task)
    return task
  }, [store])

  const remove = useCallback(async (id: string) => {
    await api.deleteTask(id)
    store.removeTask(id)
  }, [store])

  return { tasks: store.tasks, loading: store.loading, load, create, update, remove }
}
