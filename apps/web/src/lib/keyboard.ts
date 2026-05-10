/**
 * Global keyboard shortcut registry.
 * Supports single keys, modifier combos, and sequences.
 */

export type KeyModifier = 'ctrl' | 'meta' | 'alt' | 'shift'

export interface KeyBinding {
  key: string
  modifiers?: KeyModifier[]
  description: string
  group: string
  handler: (event: KeyboardEvent) => void
  when?: () => boolean
}

class KeyboardRegistry {
  private bindings: Map<string, KeyBinding> = new Map()
  private listeners: Set<(bindings: KeyBinding[]) => void> = new Set()
  private active = false

  private buildKey(key: string, modifiers: KeyModifier[] = []): string {
    const sorted = [...modifiers].sort()
    return [...sorted, key.toLowerCase()].join('+')
  }

  register(binding: KeyBinding): () => void {
    const key = this.buildKey(binding.key, binding.modifiers)
    this.bindings.set(key, binding)
    this.notifyListeners()

    return () => {
      this.bindings.delete(key)
      this.notifyListeners()
    }
  }

  private notifyListeners() {
    const all = Array.from(this.bindings.values())
    this.listeners.forEach((l) => l(all))
  }

  subscribe(listener: (bindings: KeyBinding[]) => void): () => void {
    this.listeners.add(listener)
    listener(Array.from(this.bindings.values()))
    return () => this.listeners.delete(listener)
  }

  private handleKeyDown = (event: KeyboardEvent) => {
    // Don't trigger when typing in inputs
    const target = event.target as HTMLElement
    const isInput =
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable

    const modifiers: KeyModifier[] = []
    if (event.ctrlKey) modifiers.push('ctrl')
    if (event.metaKey) modifiers.push('meta')
    if (event.altKey) modifiers.push('alt')
    if (event.shiftKey) modifiers.push('shift')

    const lookupKey = this.buildKey(event.key, modifiers)
    const binding = this.bindings.get(lookupKey)

    if (!binding) return

    // Allow cmd+k and similar global shortcuts even in inputs
    const isGlobal = modifiers.includes('meta') || modifiers.includes('ctrl')
    if (isInput && !isGlobal) return

    if (binding.when && !binding.when()) return

    event.preventDefault()
    binding.handler(event)
  }

  mount() {
    if (this.active) return
    this.active = true
    window.addEventListener('keydown', this.handleKeyDown)
  }

  unmount() {
    this.active = false
    window.removeEventListener('keydown', this.handleKeyDown)
  }

  getAll(): KeyBinding[] {
    return Array.from(this.bindings.values())
  }
}

export const keyboard = new KeyboardRegistry()

/**
 * Format a key binding for display.
 * e.g., { key: 'k', modifiers: ['meta'] } => '⌘K'
 */
export function formatKeybinding(key: string, modifiers: KeyModifier[] = []): string {
  const isMac = navigator.platform.toLowerCase().includes('mac')
  const parts: string[] = []

  if (modifiers.includes('ctrl')) parts.push(isMac ? '⌃' : 'Ctrl')
  if (modifiers.includes('meta')) parts.push(isMac ? '⌘' : 'Win')
  if (modifiers.includes('alt')) parts.push(isMac ? '⌥' : 'Alt')
  if (modifiers.includes('shift')) parts.push(isMac ? '⇧' : 'Shift')

  const keyMap: Record<string, string> = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Enter: '↵',
    Escape: 'Esc',
    Backspace: '⌫',
    Tab: '⇥',
    ' ': 'Space',
  }

  parts.push(keyMap[key] ?? key.toUpperCase())
  return parts.join('')
}
