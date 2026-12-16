import type { ProviderTimelineEvent } from '../../native-chat/agent-session-timeline/provider-timeline-event'
import type { AcpContextTimeline } from '../acp/timeline/acp-context-usage'
import { watchQoderCnSessionContextUsage } from './qoder-cn-context-usage-watcher'

/** The window the CLI was launched with (--context-window), else undefined. */
export function qoderCnLaunchContextWindow(
  args: readonly string[] | undefined
): number | undefined {
  const index = args?.indexOf('--context-window') ?? -1
  const value = index >= 0 ? Number(args?.[index + 1]) : Number.NaN
  return Number.isFinite(value) && value > 0 ? value : undefined
}

export function qoderContextUsageEvents(
  context: AcpContextTimeline,
  sessionId: string,
  percentage: number,
  at: number,
  windowTokens?: number
): ProviderTimelineEvent[] {
  const clamped = Math.min(100, Math.max(0, percentage))
  // A known window turns the ratio into a token count, so the ring shows used/window like other agents.
  if (windowTokens && windowTokens > 0) {
    return context.update(
      {
        window: { tokens: windowTokens, capturedAt: at },
        used: {
          kind: 'estimate',
          capturedAt: at,
          usage: {
            inputTokens: Math.round((clamped / 100) * windowTokens),
            cacheReadInputTokens: 0,
            cacheCreationInputTokens: 0,
            outputTokens: 0
          }
        }
      },
      { thread: sessionId }
    )
  }
  return context.update(
    { used: { kind: 'percentage', percentage: clamped, capturedAt: at } },
    { thread: sessionId }
  )
}

export function attachQoderCnContextUsageWatcher(input: {
  agent: string
  env: Readonly<Record<string, string | undefined>>
  args?: readonly string[]
  sessionId: string
  now?: () => number
  lane: {
    translator: { context: AcpContextTimeline; onDispose?: () => void }
    apply: (events: ProviderTimelineEvent[]) => void
  }
}): void {
  const windowTokens = qoderCnLaunchContextWindow(input.args)
  const watcher = watchQoderCnSessionContextUsage({
    agent: input.agent,
    env: input.env,
    sessionId: input.sessionId,
    now: input.now,
    onPercentage: (percent, at) =>
      input.lane.apply(
        qoderContextUsageEvents(
          input.lane.translator.context,
          input.sessionId,
          percent,
          at,
          windowTokens
        )
      )
  })
  input.lane.translator.onDispose = () => watcher?.stop()
}
