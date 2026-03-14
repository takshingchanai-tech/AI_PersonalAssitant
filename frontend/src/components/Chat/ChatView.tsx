import { useRef, useEffect, useState } from 'react'
import { useChat } from '../../hooks/useChat'
import { ActionBlock, TerminalBlock as TerminalBlockType, WebFetchBlock as WebFetchBlockType } from '../../types'

function TerminalBlock({ block }: { block: TerminalBlockType }) {
  return (
    <div style={{
      maxWidth: '85%',
      borderRadius: 8,
      overflow: 'hidden',
      fontFamily: 'monospace',
      fontSize: 12,
      lineHeight: 1.5,
      border: '1px solid #333',
    }}>
      <div style={{
        background: '#1a1a1a',
        padding: '4px 10px',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        borderBottom: '1px solid #333',
      }}>
        <span style={{ color: '#4ade80', userSelect: 'none' }}>$</span>
        <span style={{ color: '#e2e8f0', flex: 1, wordBreak: 'break-all' }}>{block.cmd}</span>
        {block.exit_code !== 0 && (
          <span style={{ background: '#7f1d1d', color: '#fca5a5', padding: '1px 6px', borderRadius: 4, fontSize: 11 }}>
            exit {block.exit_code}
          </span>
        )}
      </div>
      <pre style={{
        margin: 0,
        padding: '8px 10px',
        background: '#0f0f0f',
        color: '#d1d5db',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        maxHeight: 320,
        overflowY: 'auto',
      }}>
        {block.output}
      </pre>
    </div>
  )
}

function WebFetchBlock({ block }: { block: WebFetchBlockType }) {
  return (
    <div style={{
      maxWidth: '85%',
      borderRadius: 8,
      overflow: 'hidden',
      fontFamily: 'monospace',
      fontSize: 12,
      border: '1px solid #2d4a6e',
    }}>
      <div style={{
        background: '#0f2440',
        padding: '5px 10px',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}>
        <span style={{ fontSize: 13 }}>🌐</span>
        <span style={{ color: '#93c5fd', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {block.error ? `Failed: ${block.url}` : (block.title || block.url)}
        </span>
        {block.error
          ? <span style={{ background: '#7f1d1d', color: '#fca5a5', padding: '1px 6px', borderRadius: 4, fontSize: 11 }}>error</span>
          : <span style={{ background: '#14532d', color: '#86efac', padding: '1px 6px', borderRadius: 4, fontSize: 11 }}>fetched</span>
        }
      </div>
      <div style={{ background: '#0a1929', padding: '4px 10px', color: '#64748b', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {block.url}
      </div>
    </div>
  )
}

function ActionBlockRenderer({ block }: { block: ActionBlock }) {
  if (block.kind === 'terminal') return <TerminalBlock block={block.data} />
  if (block.kind === 'web_fetch') return <WebFetchBlock block={block.data} />
  return null
}

export default function ChatView() {
  const {
    messages, isStreaming, streamingContent, streamingActionBlocks,
    sendMessage, stopStream, endSession,
    voiceEnabled, setVoiceEnabled, isListening, startListening, stopListening,
  } = useChat()

  const [input, setInput] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, streamingContent, streamingActionBlocks])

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
            flexDirection: 'column',
            alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
            gap: 6,
          }}>
            {msg.action_blocks?.map((block, i) => (
              <ActionBlockRenderer key={i} block={block} />
            ))}
            {msg.content && (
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
            )}
          </div>
        ))}

        {isStreaming && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
            {streamingActionBlocks.map((block, i) => (
              <ActionBlockRenderer key={i} block={block} />
            ))}
            {streamingContent ? (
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
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                {streamingActionBlocks.length > 0 ? 'Processing…' : 'Thinking…'}
              </div>
            )}
          </div>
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
