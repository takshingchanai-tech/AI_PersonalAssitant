import React, { useRef, useState, useCallback } from 'react'
import {
  View, Text, TextInput, FlatList, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform, Animated,
  Linking,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useChat } from '../hooks/useChat'
import { ActionBlock, TerminalBlock as TerminalBlockType, WebFetchBlock as WebFetchBlockType } from '../types'
import { colors, radii, spacing } from '../theme'

function TerminalBlock({ block }: { block: TerminalBlockType }) {
  return (
    <View style={styles.terminalContainer}>
      <View style={styles.terminalHeader}>
        <Text style={styles.terminalPrompt}>$</Text>
        <Text style={styles.terminalCmd} numberOfLines={2}>{block.cmd}</Text>
        {block.exit_code !== 0 && (
          <View style={styles.exitBadge}>
            <Text style={styles.exitBadgeText}>exit {block.exit_code}</Text>
          </View>
        )}
      </View>
      <View style={styles.terminalBody}>
        <Text style={styles.terminalOutput}>{block.output}</Text>
      </View>
    </View>
  )
}

function WebFetchBlock({ block }: { block: WebFetchBlockType }) {
  return (
    <View style={styles.webFetchContainer}>
      <View style={styles.webFetchHeader}>
        <Text style={styles.webFetchIcon}>🌐</Text>
        <Text style={styles.webFetchTitle} numberOfLines={1}>
          {block.error ? `Failed: ${block.url}` : (block.title || block.url)}
        </Text>
        <View style={[styles.webFetchBadge, block.error ? styles.webFetchBadgeError : styles.webFetchBadgeOk]}>
          <Text style={styles.webFetchBadgeText}>{block.error ? 'error' : 'fetched'}</Text>
        </View>
      </View>
      <TouchableOpacity onPress={() => Linking.openURL(block.url)}>
        <Text style={styles.webFetchUrl} numberOfLines={1}>{block.url}</Text>
      </TouchableOpacity>
    </View>
  )
}

function ActionBlockRenderer({ block }: { block: ActionBlock }) {
  if (block.kind === 'terminal') return <TerminalBlock block={block.data} />
  if (block.kind === 'web_fetch') return <WebFetchBlock block={block.data} />
  return null
}

function CursorBlink() {
  const opacity = useRef(new Animated.Value(1)).current
  React.useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0, duration: 500, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 500, useNativeDriver: true }),
      ])
    )
    anim.start()
    return () => anim.stop()
  }, [opacity])
  return <Animated.Text style={[styles.cursor, { opacity }]}>▌</Animated.Text>
}

export default function ChatScreen() {
  const {
    messages, isStreaming, streamingContent, streamingActionBlocks,
    sendMessage, stopStream, endSession,
    voiceEnabled, setVoiceEnabled, isListening, startListening, stopListening,
  } = useChat()

  const [input, setInput] = useState('')
  const flatListRef = useRef<FlatList>(null)

  const submit = useCallback(() => {
    const text = input.trim()
    if (!text) return
    setInput('')
    sendMessage(text)
  }, [input, sendMessage])

  // Build flat data for FlatList: messages + optional streaming row
  type ListItem =
    | { type: 'message'; id: string; msg: typeof messages[0] }
    | { type: 'streaming'; id: string }
    | { type: 'empty'; id: string }

  const data: ListItem[] = []
  if (messages.length === 0 && !isStreaming) {
    data.push({ type: 'empty', id: 'empty' })
  } else {
    for (const msg of messages) {
      data.push({ type: 'message', id: msg.id, msg })
    }
    if (isStreaming) {
      data.push({ type: 'streaming', id: 'streaming' })
    }
  }

  const renderItem = ({ item }: { item: ListItem }) => {
    if (item.type === 'empty') {
      return (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>🤖</Text>
          <Text style={styles.emptyText}>Start a conversation. I remember you across sessions.</Text>
        </View>
      )
    }
    if (item.type === 'streaming') {
      return (
        <View style={[styles.messageRow, { alignItems: 'flex-start' }]}>
          {streamingActionBlocks.map((block, i) => (
            <ActionBlockRenderer key={i} block={block} />
          ))}
          {streamingContent ? (
            <View style={[styles.bubble, styles.bubbleAssistant]}>
              <Text style={styles.bubbleText}>
                {streamingContent}<CursorBlink />
              </Text>
            </View>
          ) : (
            <Text style={styles.thinkingText}>
              {streamingActionBlocks.length > 0 ? 'Processing…' : 'Thinking…'}
            </Text>
          )}
        </View>
      )
    }
    // message
    const msg = item.msg
    return (
      <View style={[styles.messageRow, msg.role === 'user' ? { alignItems: 'flex-end' } : { alignItems: 'flex-start' }]}>
        {msg.action_blocks?.map((block, i) => (
          <ActionBlockRenderer key={i} block={block} />
        ))}
        {msg.content ? (
          <View style={[styles.bubble, msg.role === 'user' ? styles.bubbleUser : styles.bubbleAssistant]}>
            <Text style={styles.bubbleText}>{msg.content}</Text>
          </View>
        ) : null}
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Chat</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={() => setVoiceEnabled(!voiceEnabled)} style={styles.headerBtn}>
            <Ionicons
              name={voiceEnabled ? 'volume-high' : 'volume-mute'}
              size={18}
              color={voiceEnabled ? colors.accent : colors.textMuted}
            />
          </TouchableOpacity>
          <TouchableOpacity onPress={endSession} style={styles.headerBtn}>
            <Text style={[styles.headerBtnText, { color: colors.yellow }]}>End Session</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Messages */}
      <FlatList
        ref={flatListRef}
        data={data}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.messageList}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        onLayout={() => flatListRef.current?.scrollToEnd({ animated: false })}
      />

      {/* Input bar */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        <View style={styles.inputBar}>
          <TextInput
            style={styles.textInput}
            value={input}
            onChangeText={setInput}
            placeholder="Message…"
            placeholderTextColor={colors.textMuted}
            multiline
            editable={!isStreaming}
            returnKeyType="send"
            blurOnSubmit={false}
            onSubmitEditing={submit}
          />
          <TouchableOpacity
            onPress={isListening ? stopListening : startListening}
            disabled={isStreaming}
            style={[styles.iconBtn, isListening && styles.iconBtnActive]}
          >
            <Ionicons name="mic" size={20} color={isListening ? colors.red : colors.textSecondary} />
          </TouchableOpacity>
          {isStreaming ? (
            <TouchableOpacity onPress={stopStream} style={styles.stopBtn}>
              <Text style={styles.stopBtnText}>Stop</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={submit}
              disabled={!input.trim()}
              style={[styles.sendBtn, !input.trim() && styles.sendBtnDisabled]}
            >
              <Ionicons name="send" size={18} color={input.trim() ? '#fff' : colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.bgSurface,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  headerBtnText: {
    fontSize: 13,
    fontWeight: '500',
  },
  messageList: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    flexGrow: 1,
  },
  messageRow: {
    marginBottom: spacing.sm,
    gap: 6,
  },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.md,
  },
  bubbleUser: {
    backgroundColor: colors.accent,
    borderBottomRightRadius: 4,
    alignSelf: 'flex-end',
  },
  bubbleAssistant: {
    backgroundColor: colors.bgElevated,
    borderBottomLeftRadius: 4,
    alignSelf: 'flex-start',
  },
  bubbleText: {
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 22,
  },
  thinkingText: {
    color: colors.textMuted,
    fontSize: 13,
    fontStyle: 'italic',
  },
  cursor: {
    color: colors.textSecondary,
  },
  emptyState: {
    alignItems: 'center',
    marginTop: 80,
    gap: spacing.sm,
  },
  emptyIcon: {
    fontSize: 40,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bgSurface,
    gap: spacing.sm,
  },
  textInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 120,
    backgroundColor: colors.bgElevated,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    color: colors.textPrimary,
    fontSize: 15,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconBtnActive: {
    borderColor: colors.red,
    backgroundColor: 'rgba(224,92,106,0.1)',
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  sendBtnDisabled: {
    backgroundColor: colors.bgElevated,
  },
  stopBtn: {
    paddingHorizontal: spacing.md,
    height: 42,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stopBtnText: {
    color: colors.textPrimary,
    fontSize: 14,
  },
  // Terminal block
  terminalContainer: {
    maxWidth: '90%',
    borderRadius: radii.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#333',
    marginBottom: 4,
  },
  terminalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#1a1a1a',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  terminalPrompt: {
    color: '#4ade80',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 12,
  },
  terminalCmd: {
    flex: 1,
    color: '#e2e8f0',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 12,
  },
  exitBadge: {
    backgroundColor: '#7f1d1d',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  exitBadgeText: {
    color: '#fca5a5',
    fontSize: 11,
  },
  terminalBody: {
    backgroundColor: '#0f0f0f',
    paddingHorizontal: 10,
    paddingVertical: 8,
    maxHeight: 200,
  },
  terminalOutput: {
    color: '#d1d5db',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 12,
    lineHeight: 18,
  },
  // Web fetch block
  webFetchContainer: {
    maxWidth: '90%',
    borderRadius: radii.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#2d4a6e',
    marginBottom: 4,
  },
  webFetchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0f2440',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  webFetchIcon: {
    fontSize: 14,
  },
  webFetchTitle: {
    flex: 1,
    color: '#93c5fd',
    fontSize: 12,
  },
  webFetchBadge: {
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  webFetchBadgeOk: {
    backgroundColor: '#14532d',
  },
  webFetchBadgeError: {
    backgroundColor: '#7f1d1d',
  },
  webFetchBadgeText: {
    color: '#86efac',
    fontSize: 11,
  },
  webFetchUrl: {
    backgroundColor: '#0a1929',
    paddingHorizontal: 10,
    paddingVertical: 4,
    color: '#64748b',
    fontSize: 11,
  },
})
