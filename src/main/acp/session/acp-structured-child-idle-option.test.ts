import { describe, expect, it } from 'vitest'
import type { AcpStructuredChild } from './children/acp-structured-child'
import { canSetAcpOptionWhileIdle } from './children/acp-structured-child'

const child = (running: boolean): AcpStructuredChild =>
  ({
    lane: {},
    turns: { running },
    fence: 2,
    journalClosed: null,
    closeRequested: false,
    options: {
      write: (key: string, value: string) =>
        key === 'model'
          ? { method: 'config', configId: 'model', value }
          : key === 'effort'
            ? { method: 'config', configId: 'reasoning_effort', value }
            : key === 'permissionMode'
              ? { method: 'config', configId: 'mode', value }
              : null
    }
  }) as unknown as AcpStructuredChild

describe('ACP idle option writes', () => {
  it('allows model and effort config writes while idle only', () => {
    const idle = child(false)
    expect(
      canSetAcpOptionWhileIdle(idle, { sessionId: 's', fence: 2, key: 'model', value: 'm' })
    ).toBe(true)
    expect(
      canSetAcpOptionWhileIdle(idle, { sessionId: 's', fence: 2, key: 'effort', value: 'high' })
    ).toBe(true)
    expect(
      canSetAcpOptionWhileIdle(idle, {
        sessionId: 's',
        fence: 2,
        key: 'permissionMode',
        value: 'plan'
      })
    ).toBe(false)
    expect(
      canSetAcpOptionWhileIdle(idle, { sessionId: 's', fence: 1, key: 'effort', value: 'high' })
    ).toBe(false)
    expect(
      canSetAcpOptionWhileIdle(child(true), {
        sessionId: 's',
        fence: 2,
        key: 'effort',
        value: 'high'
      })
    ).toBe(false)
  })
})
