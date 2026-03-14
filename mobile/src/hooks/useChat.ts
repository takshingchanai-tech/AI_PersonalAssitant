import { useRef, useCallback, useEffect, useState } from 'react'
import { Alert } from 'react-native'
import EventSource from 'react-native-sse'
import * as Speech from 'expo-speech'
import { useChatStore } from '../store/chatStore'
import { useCalendarStore } from '../store/calendarStore'
import { useNotesStore } from '../store/notesStore'
import { useWebsitesStore } from '../store/websitesStore'
import { endConversation, getEvents, getNotes, getWebsites } from '../api'
import { BACKEND_URL } from '../config'
import { Message } from '../types'

export function useChat() {
  const store = useChatStore()
  const calStore = useCalendarStore()
  const notesStore = useNotesStore()
  const websitesStore = useWebsitesStore()

  const [voiceEnabled, setVoiceEnabled] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const esRef = useRef<EventSource | null>(null)

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || store.isStreaming) return

    const userMsg: Message = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
    }
    store.addMessage(userMsg)
    store.setStreaming(true)

    // Close any existing stream
    esRef.current?.close()

    const es = new EventSource(`${BACKEND_URL}/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, session_id: store.sessionId }),
    })
    esRef.current = es

    es.addEventListener('message', (e) => {
      if (!e.data) return
      try {
        const event = JSON.parse(e.data)
        if (event.type === 'chunk') {
          store.appendStreamChunk(event.text)
        } else if (event.type === 'terminal_block') {
          store.addTerminalBlock({
            cmd: event.cmd,
            output: event.output,
            exit_code: event.exit_code,
          })
        } else if (event.type === 'web_fetch') {
          store.addWebFetchBlock({
            url: event.url,
            title: event.title,
            error: event.error,
          })
        } else if (event.type === 'done') {
          store.finalizeStream()
          es.close()
          if (voiceEnabled) {
            const msgs = useChatStore.getState().messages
            const content = msgs[msgs.length - 1]?.content ?? ''
            if (content) {
              Speech.stop()
              Speech.speak(content, { language: 'en-US' })
            }
          }
        } else if (event.type === 'auto_saved') {
          if (event.events?.length) getEvents().then(calStore.setEvents)
          if (event.notes?.length) getNotes().then(notesStore.setNotes)
          if (event.websites?.length) getWebsites().then(websitesStore.setWebsites)
        } else if (event.type === 'error') {
          store.finalizeStream()
          es.close()
        }
      } catch {}
    })

    es.addEventListener('error', (e: any) => {
      if (e?.type !== 'close') {
        console.error('SSE error:', e)
      }
      store.finalizeStream()
    })

    es.addEventListener('close', () => {
      store.finalizeStream()
    })
  }, [store, voiceEnabled, calStore, notesStore, websitesStore])

  const stopStream = useCallback(() => {
    esRef.current?.close()
    store.finalizeStream()
  }, [store])

  const endSession = useCallback(() => {
    store.clearMessages()
    endConversation().catch((e) => console.error('End session failed:', e))
  }, [store])

  // Voice input stub — expo-speech-recognition requires a dev build
  const startListening = useCallback(() => {
    Alert.alert(
      'Voice Input',
      'Voice input requires a development build (npx expo run:ios). Type your message instead.'
    )
  }, [])

  const stopListening = useCallback(() => {
    setIsListening(false)
  }, [])

  useEffect(() => {
    return () => {
      esRef.current?.close()
      Speech.stop()
    }
  }, [])

  return {
    messages: store.messages,
    isStreaming: store.isStreaming,
    streamingContent: store.streamingContent,
    streamingActionBlocks: store.streamingActionBlocks,
    sendMessage,
    stopStream,
    endSession,
    voiceEnabled,
    setVoiceEnabled,
    isListening,
    startListening,
    stopListening,
  }
}
