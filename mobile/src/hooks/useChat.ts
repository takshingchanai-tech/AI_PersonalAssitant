import { useRef, useCallback, useEffect, useState } from 'react'
import { Alert } from 'react-native'
import { fetchEventSource } from '@microsoft/fetch-event-source'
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
  const abortCtrlRef = useRef<AbortController | null>(null)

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

    const ctrl = new AbortController()
    abortCtrlRef.current = ctrl

    try {
      await fetchEventSource(`${BACKEND_URL}/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, session_id: store.sessionId }),
        signal: ctrl.signal,
        onmessage(ev) {
          try {
            const event = JSON.parse(ev.data)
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
            }
          } catch {}
        },
        onerror(err) {
          if (err?.name !== 'AbortError') {
            console.error('SSE error:', err)
          }
          store.finalizeStream()
          throw err // stop retrying
        },
        onclose() {
          store.finalizeStream()
        },
      })
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error('Stream error:', err)
      }
      store.finalizeStream()
    }
  }, [store, voiceEnabled, calStore, notesStore, websitesStore])

  const stopStream = useCallback(() => {
    abortCtrlRef.current?.abort()
    store.finalizeStream()
  }, [store])

  const endSession = useCallback(() => {
    store.clearMessages()
    endConversation().catch((e) => console.error('End session failed:', e))
  }, [store])

  // Voice input stub — expo-av or @react-native-voice/voice needed for full STT
  const startListening = useCallback(() => {
    Alert.alert('Voice Input', 'Voice input requires expo-av. Type your message instead.')
  }, [])

  const stopListening = useCallback(() => {
    setIsListening(false)
  }, [])

  useEffect(() => {
    return () => {
      abortCtrlRef.current?.abort()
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
