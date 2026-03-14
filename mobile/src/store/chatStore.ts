import { create } from 'zustand'
import { Message, ActionBlock, TerminalBlock, WebFetchBlock } from '../types'

interface ChatStore {
  messages: Message[]
  isStreaming: boolean
  streamingContent: string
  streamingActionBlocks: ActionBlock[]
  sessionId: string
  addMessage: (msg: Message) => void
  setStreaming: (v: boolean) => void
  appendStreamChunk: (text: string) => void
  addTerminalBlock: (block: TerminalBlock) => void
  addWebFetchBlock: (block: WebFetchBlock) => void
  finalizeStream: () => void
  clearMessages: () => void
}

export const useChatStore = create<ChatStore>((set, get) => ({
  messages: [],
  isStreaming: false,
  streamingContent: '',
  streamingActionBlocks: [],
  sessionId: `session_${Date.now()}`,

  addMessage: (msg) => set((s) => ({ messages: [...s.messages, msg] })),

  setStreaming: (v) => set({
    isStreaming: v,
    streamingContent: v ? '' : get().streamingContent,
    streamingActionBlocks: v ? [] : get().streamingActionBlocks,
  }),

  appendStreamChunk: (text) =>
    set((s) => ({ streamingContent: s.streamingContent + text })),

  addTerminalBlock: (block) =>
    set((s) => ({
      streamingActionBlocks: [...s.streamingActionBlocks, { kind: 'terminal', data: block }],
    })),

  addWebFetchBlock: (block) =>
    set((s) => ({
      streamingActionBlocks: [...s.streamingActionBlocks, { kind: 'web_fetch', data: block }],
    })),

  finalizeStream: () => {
    const { streamingContent, streamingActionBlocks, messages } = get()
    if (!streamingContent && streamingActionBlocks.length === 0) return
    const msg: Message = {
      id: `ai_${Date.now()}`,
      role: 'assistant',
      content: streamingContent,
      timestamp: Date.now(),
      action_blocks: streamingActionBlocks.length > 0 ? [...streamingActionBlocks] : undefined,
    }
    set({ messages: [...messages, msg], isStreaming: false, streamingContent: '', streamingActionBlocks: [] })
  },

  clearMessages: () => set({ messages: [], streamingContent: '', streamingActionBlocks: [], isStreaming: false }),
}))
