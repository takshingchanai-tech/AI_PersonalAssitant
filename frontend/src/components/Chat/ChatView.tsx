import { useRef, useEffect, useState } from 'react'
import { useChat } from '../../hooks/useChat'

export default function ChatView() {
  const {
    messages, isStreaming, streamingContent,
    sendMessage, stopStream, endSession,
    voiceEnabled, setVoiceEnabled, isListening, startListening, stopListening,
  } = useChat()

  const [input, setInput] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, streamingContent])

  useEffect(() => {
    if (!isStreaming) inputRef.current?.focus()
  }, [isStreaming])

  const submit = () => {
    const text = input.trim()
    if (!text) return
    setInput('')
    sendMessage(text)
  }

  const handleKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '16px 24px', borderBottom: '1px solid var(--border)',
        background: 'var(--bg-surface)',
      }}>
        <h1 style={{ fontSize: 16, fontWeight: 600 }}>Chat</h1>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn btn-ghost"
            onClick={() => setVoiceEnabled(!voiceEnabled)}
            title={voiceEnabled ? 'Disable voice output' : 'Enable voice output'}
          >
            {voiceEnabled ? '🔊' : '🔇'} Voice
          </button>
          <button className="btn btn-ghost" onClick={endSession} style={{ color: 'var(--yellow)' }}>
            End Session
          </button>
        </div>
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {messages.length === 0 && (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: 60 }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>🤖</div>
            <div>Start a conversation. I remember you across sessions.</div>
          </div>
        )}
        {messages.map((msg) => (
          <div key={msg.id} style={{
            display: 'flex',
            justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
          }}>
            <div style={{
              maxWidth: '75%',
              padding: '10px 14px',
              borderRadius: msg.role === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
              background: msg.role === 'user' ? 'var(--accent)' : 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              lineHeight: 1.6,
            }}>
              {msg.content}
            </div>
          </div>
        ))}
        {isStreaming && streamingContent && (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <div style={{
              maxWidth: '75%',
              padding: '10px 14px',
              borderRadius: '16px 16px 16px 4px',
              background: 'var(--bg-elevated)',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              lineHeight: 1.6,
            }}>
              {streamingContent}
              <span style={{ opacity: 0.5, animation: 'pulse 1s infinite' }}>▌</span>
            </div>
          </div>
        )}
        {isStreaming && !streamingContent && (
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Thinking…</div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <div style={{
        padding: '12px 24px',
        borderTop: '1px solid var(--border)',
        background: 'var(--bg-surface)',
        display: 'flex',
        gap: 8,
        alignItems: 'flex-end',
      }}>
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Message… (Enter to send, Shift+Enter for newline)"
          rows={1}
          style={{ flex: 1, minHeight: 42, maxHeight: 160, resize: 'none' }}
          disabled={isStreaming}
        />
        {/* Mic button */}
        <button
          className={`btn ${isListening ? 'btn-danger' : 'btn-ghost'}`}
          onClick={isListening ? stopListening : startListening}
          disabled={isStreaming}
          title={isListening ? 'Stop listening' : 'Start voice input'}
          style={{ minWidth: 42, justifyContent: 'center' }}
        >
          🎤
        </button>
        {isStreaming ? (
          <button className="btn btn-ghost" onClick={stopStream}>Stop</button>
        ) : (
          <button className="btn btn-primary" onClick={submit} disabled={!input.trim()}>Send</button>
        )}
      </div>

    </div>
  )
}
