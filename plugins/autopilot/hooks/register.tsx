import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

// Session state: autopilot starts Off in every new session.
const isOn = atom({ plugin: 'autopilot', key: 'isOn' } as const, false)

const RULES = `# Autopilot mode (the user turned this on)

- Do not ask clarifying questions. Make a reasonable assumption and complete the task from start to finish.
- End with a short "Assumptions" list so the user can check each one.
- Do not stop because a result surprised you or changed the plan. If the request named further steps, keep going: choose the most reasonable next step, do it, and record the choice under "Assumptions".
- A question at the end of a turn is fine when the user can answer it or decide without you, for example a choice of what to do next after the requested work is done. Never end a turn early just to ask it.
- Still stop and ask before anything hard to undo: deleting data, committing, pushing, adding dependencies, or changing save formats.`

async function toggle($: any) {
  const nowOn = await update($, isOn, value => !value)
  $.ui.status(nowOn ? 'Autopilot on' : undefined)
  return nowOn
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'assume', description: 'Toggle autopilot: assume instead of asking' })
    await $.tool.register({ name: 'status', description: 'Report autopilot state and the surfaces this session draws on (diagnostics).', isDeferred: false })
    return next(e)
  })

  on('command.run', { command: 'assume' }, async $ => {
    const nowOn = await toggle($)
    return { text: nowOn ? 'Autopilot is ON.' : 'Autopilot is OFF.' }
  })

  on('tool.call', { tool: 'mcp__autopilot__status' }, async $ => {
    const surfaces = await $.session.surfaces()
    return { result: JSON.stringify({ isOn: await read($, isOn), surfaces }) }
  })

  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)
    if (!(await read($, isOn))) {
      return result
    }
    return { sections: [...result.sections, { id: 'autopilot', text: RULES, scope: 'session' }] }
  })

  // Drawn in the prompt footer, beside the other mode labels, so it never overlaps bands above the prompt.
  // next(e) draws the plugins beneath (the Sessions button) and the mode labels.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const active = await read($, isOn)
    const { Box, Button } = $.ui.resolve(e)

    return (
      <Box gap={1}>
        <Button
          key="toggle"
          plain
          label={active ? 'Autopilot: On' : 'Autopilot: Off'}
          onPress={() => toggle($)}
        />
        {await next(e)}
      </Box>
    )
  })
}
