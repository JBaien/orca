import { describe, expect, it } from 'vitest'
import { AcpContextTimeline } from './acp-context-usage'

describe('ACP percentage context usage', () => {
  it('emits percentage readings and ignores repeats regardless of capture time', () => {
    const timeline = new AcpContextTimeline()
    const join = { thread: 'session-1' }
    const first = timeline.update(
      { used: { kind: 'percentage', percentage: 60, capturedAt: 1 } },
      join
    )
    expect(first).toEqual([
      {
        type: 'context.usage',
        usage: { used: { kind: 'percentage', percentage: 60, capturedAt: 1 } },
        join
      }
    ])
    expect(
      timeline.update({ used: { kind: 'percentage', percentage: 60, capturedAt: 2 } }, join)
    ).toEqual([])
    expect(
      timeline.update({ used: { kind: 'percentage', percentage: 70, capturedAt: 3 } }, join)
    ).toHaveLength(1)
  })
})
