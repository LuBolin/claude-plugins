export type SessionRow = {
  sessionId: string
  title: string
  cwd?: string
  isArchived: boolean
  isRunning: boolean
  lastActivityAt?: string
}

declare module 'claude-code' {
  interface PluginState {
    'session-bulk': {
      sessions: Shaped<SessionRow[]>
      selected: Shaped<string[]>
      showArchived: Shaped<boolean>
      status: Shaped<string>
    }
  }
}
