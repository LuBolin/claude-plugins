import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { SessionRow } from '../types'

const PANE = 'session-bulk'
const SERVER = 'ccd_session_mgmt'
const sessions = atom({ plugin: 'session-bulk', key: 'sessions' } as const, [] as SessionRow[], { shape: 'rows-1' })
const selected = atom({ plugin: 'session-bulk', key: 'selected' } as const, [] as string[], { shape: 'ids-1' })
const showArchived = atom({ plugin: 'session-bulk', key: 'showArchived' } as const, false, { shape: 'bool-1' })
const status = atom({ plugin: 'session-bulk', key: 'status' } as const, '', { shape: 'text-1' })

const textOf = (r: { content: readonly { type: string; text?: string }[] }) =>
  r.content.map(c => (c.type === 'text' ? c.text ?? '' : '')).join('\n')

const age = (iso?: string) => {
  if (!iso) return ''
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000)
  return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`
}
const folder = (cwd?: string) => cwd?.split(/[\\/]/).filter(Boolean).pop() ?? ''

async function refresh($: EngineInterface) {
  await update($, status, () => 'Loading…')
  const r = await $.mcp.call(SERVER, 'list_sessions', {
    limit: 500,
    include_archived: await read($, showArchived),
  })
  if (r.isError) return update($, status, () => `List failed: ${textOf(r)}`)
  let rows: SessionRow[] = []
  try {
    rows = JSON.parse(textOf(r))
  } catch {
    return update($, status, () => `Unexpected list output: ${textOf(r).slice(0, 200)}`)
  }
  const ids = new Set(rows.map(s => s.sessionId))
  await update($, sessions, () => rows)
  await update($, selected, sel => sel.filter(id => ids.has(id)))
  await update($, status, () => `${rows.length} sessions`)
}

// The app shows its own approval card for each archive/unarchive (unless auto/bypass) and one card per delete batch.
async function act($: EngineInterface, verb: 'archive' | 'unarchive' | 'delete') {
  const ids = await read($, selected)
  if (ids.length === 0) return update($, status, () => 'Nothing selected.')
  const lines: string[] = []
  if (verb === 'delete') {
    for (let i = 0; i < ids.length; i += 25) {
      await update($, status, () => `Deleting… (approve the card in the app)`)
      const r = await $.mcp.call(SERVER, 'delete_session', {
        session_ids: ids.slice(i, i + 25),
        reason: 'Bulk delete from session-bulk pane',
      })
      lines.push(textOf(r))
    }
  } else {
    let n = 0
    for (const id of ids) {
      await update($, status, () => `${verb} ${++n}/${ids.length}…`)
      const r = await $.mcp.call(SERVER, `${verb}_session`, {
        session_id: id,
        ...(verb === 'archive' ? { reason: 'Bulk archive from session-bulk pane' } : {}),
      })
      if (r.isError) lines.push(`${id}: ${textOf(r)}`)
    }
  }
  await update($, selected, () => [])
  await refresh($)
  const errs = lines.filter(Boolean).join(' | ').slice(0, 400)
  await update($, status, s => `${verb} done. ${s}${errs ? ` — ${errs}` : ''}`)
}

async function openPane($: EngineInterface) {
  await $.ui.open({ id: PANE, title: 'Sessions' })
  void refresh($)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'sessions', description: 'Bulk select sessions to archive or delete' })
    return next(e)
  })

  on('command.run', { command: 'sessions' }, async $ => {
    await openPane($)
    return { text: 'Sessions pane opened.' }
  })

  // In the prompt footer beside autopilot's toggle; next(e) keeps the other plugins' footer items and the mode labels.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const { Box, Button } = $.ui.resolve(e)
    return (
      <Box gap={1}>
        <Button key="sessions" plain label="Sessions" onPress={() => openPane($)} />
        {await next(e)}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const rows = await read($, sessions)
    const sel = new Set(await read($, selected))
    const archived = await read($, showArchived)
    const msg = await read($, status)
    // Map keeps the newest-first order of each project's first session.
    const byCwd = new Map<string, SessionRow[]>()
    for (const r of rows) byCwd.set(r.cwd ?? '', [...(byCwd.get(r.cwd ?? '') ?? []), r])
    const groups = [...byCwd]
    const toggle = (id: string) =>
      update($, selected, s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]))
    // Panes have no sticky footer or in-pane right-click, so the bar repeats under every card holding a selection.
    const actions = (k: string) => (
      <Box flexDirection="row" gap={1} flexWrap="wrap">
        <Button key={`${k}:archive`} variant="primary" onPress={() => act($, 'archive')}>{`Archive (${sel.size})`}</Button>
        {archived && <Button key={`${k}:unarchive`} onPress={() => act($, 'unarchive')}>{`Unarchive (${sel.size})`}</Button>}
        <Button key={`${k}:delete`} onPress={() => act($, 'delete')}>{`Delete (${sel.size})`}</Button>
        {k !== 'top' && <Button key={`${k}:clear`} onPress={() => update($, selected, () => [])}>Clear</Button>}
      </Box>
    )

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" gap={1} flexWrap="wrap">
          <Button key="refresh" onPress={() => refresh($)}>Refresh</Button>
          <Button key="archived" onPress={async () => { await update($, showArchived, v => !v); await refresh($) }}>
            {archived ? 'Hide archived' : 'Show archived'}
          </Button>
          <Button key="all" onPress={() => update($, selected, () => rows.map(r => r.sessionId))}>Select all</Button>
          <Button key="none" onPress={() => update($, selected, () => [])}>Clear</Button>
        </Box>
        {actions('top')}
        {msg !== '' && <Text dimColor>{msg}</Text>}
        {rows.length === 0 && <Text dimColor>No sessions loaded. Press Refresh.</Text>}
        {groups.map(([cwd, list]) => {
          const ids = list.map(r => r.sessionId)
          const allOn = ids.every(id => sel.has(id))
          return (
            <Box flexDirection="column" marginTop={1} borderStyle="round" borderColor="gray" paddingLeft={1}>
              <Box flexDirection="row" gap={1} alignItems="center">
                <Button
                  key={`g:${cwd}`}
                  plain
                  onPress={() => update($, selected, s => (allOn ? s.filter(id => !ids.includes(id)) : [...new Set([...s, ...ids])]))}
                >
                  {allOn ? '☑' : '☐'}
                </Button>
                <Text bold>{folder(cwd) || '(no folder)'}</Text>
                <Text dimColor>{`${list.length}`}</Text>
              </Box>
              <Text dimColor wrap="truncate-middle">{cwd}</Text>
              <Box flexDirection="column" paddingLeft={2}>
                {list.map(r => (
                  <Box flexDirection="row" gap={1}>
                    <Button key={r.sessionId} plain onPress={() => toggle(r.sessionId)}>
                      {`${sel.has(r.sessionId) ? '☑' : '☐'} ${r.title || '(untitled)'}`}
                    </Button>
                    <Text dimColor>{`${age(r.lastActivityAt)}${r.isArchived ? ' · archived' : ''}${r.isRunning ? ' · running' : ''}`}</Text>
                  </Box>
                ))}
              </Box>
              {ids.some(id => sel.has(id)) && <Box marginTop={1}>{actions(`g:${cwd}`)}</Box>}
            </Box>
          )
        })}
      </Box>
    )
  })
}
