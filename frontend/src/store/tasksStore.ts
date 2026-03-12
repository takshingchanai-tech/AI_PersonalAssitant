import { create } from 'zustand'
import { Task } from '../types'

interface TasksStore {
  tasks: Task[]
  loading: boolean
  setTasks: (t: Task[]) => void
  addTask: (t: Task) => void
  updateTask: (t: Task) => void
  removeTask: (id: string) => void
  setLoading: (v: boolean) => void
}

export const useTasksStore = create<TasksStore>((set) => ({
  tasks: [],
  loading: false,
  setTasks: (tasks) => set({ tasks }),
  addTask: (task) => set((s) => ({ tasks: [task, ...s.tasks] })),
  updateTask: (task) =>
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === task.id ? task : t)) })),
  removeTask: (id) => set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) })),
  setLoading: (loading) => set({ loading }),
}))
