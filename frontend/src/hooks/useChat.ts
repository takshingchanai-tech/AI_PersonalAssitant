import { useRef, useCallback, useEffect, useState } from 'react'
import { useChatStore } from '../store/chatStore'
import { useCalendarStore } from '../store/calendarStore'
import { useNotesStore } from '../store/notesStore'
import { useWebsitesStore } from '../store/websitesStore'
import { endConversation, getEvents, getNotes, getWebsites } from '../api'
import { Message } from '../types'

export function useChat() {
  const store = useChatStore()
  const calStore = useCalendarStore()
  const notesStore = useNotesStore()
  const websitesStore = useWebsitesStore()

  const [voiceEnabled, setVoiceEnabled] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const recognitionRef = useRef<any>(null)
  const abortRef = useRef<AbortController | null>(null)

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

    abortRef.current = new AbortController()

    try {
      const res = await fetch('/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, session_id: store.sessionId }),
        signal: abortRef.current.signal,
      })

      if (!res.ok || !res.body) throw new Error('Stream failed')

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const event = JSON.parse(line.slice(6))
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
              // speak if voice enabled
              if (voiceEnabled) {
                const msgs = useChatStore.getState().messages
              const content = msgs[msgs.length - 1]?.content ?? ''
                speakText(content)
              }
            } else if (event.type === 'auto_saved') {
              // Refresh affected stores
              if (event.events?.length) getEvents().then(calStore.setEvents)
              if (event.notes?.length) getNotes().then(notesStore.setNotes)
              if (event.websites?.length) getWebsites().then(websitesStore.setWebsites)
            } else if (event.type === 'error') {
              store.finalizeStream()
            }
          } catch {}
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error('Stream error:', err)
      }
      store.finalizeStream()
    }
  }, [store, voiceEnabled, calStore, notesStore, websitesStore])

  const stopStream = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  const endSession = useCallback(() => {
    store.clearMessages()
    endConversation().catch((e) => console.error('End session failed:', e))
  }, [store])

  // Voice input (Web Speech API)
  const startListening = useCallback(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) return
    const recognition = new SR()
    recognition.lang = 'en-US'
    recognition.interimResults = false
    recognition.onresult = (e: any) => {
      const transcript = e.results[0][0].transcript
      sendMessage(transcript)
    }
    recognition.onend = () => setIsListening(false)
    recognition.onerror = () => setIsListening(false)
    recognition.start()
    recognitionRef.current = recognition
    setIsListening(true)
  }, [sendMessage])

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop()
    setIsListening(false)
  }, [])

  useEffect(() => {
    return () => { abortRef.current?.abort() }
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

function speakText(text: string) {
  if (!('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const utt = new SpeechSynthesisUtterance(text)
  utt.lang = 'en-US'
  window.speechSynthesis.speak(utt)
}
