import { create } from 'zustand'
import { Message } from '../types'

interface ChatStore {
  messages: Message[]
  isStreaming: boolean
  streamingContent: string
  sessionId: string
  addMessage: (msg: Message) => void
  setStreaming: (v: boolean) => void
  appendStreamChunk: (text: string) => void
  finalizeStream: () => void
  clearMessages: () => void
}

export const useChatStore = create<ChatStore>((set, get) => ({
  messages: [],
  isStreaming: false,
  streamingContent: '',
  sessionId: `session_${Date.now()}`,

  addMessage: (msg) => set((s) => ({ messages: [...s.messages, msg] })),

  setStreaming: (v) => set({ isStreaming: v, streamingContent: v ? '' : get().streamingContent }),

  appendStreamChunk: (text) =>
    set((s) => ({ streamingContent: s.streamingContent + text })),

  finalizeStream: () => {
    const { streamingContent, messages } = get()
    if (!streamingContent) return
    const msg: Message = {
      id: `ai_${Date.now()}`,
      role: 'assistant',
      content: streamingContent,
      timestamp: Date.now(),
    }
    set({ messages: [...messages, msg], isStreaming: false, streamingContent: '' })
  },

  clearMessages: () => set({ messages: [], streamingContent: '', isStreaming: false }),
}))
