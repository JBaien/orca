import { appendFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  qoderCnContextPercentageFromTranscriptLine,
  watchQoderCnContextUsage
} from './qoder-cn-context-usage-watcher'

const assistantLine = (ratio: number): string =>
  JSON.stringify({ type: 'assistant', message: { usage: { context_usage_ratio: ratio } } })

describe('QoderCN context usage watcher', () => {
  it('reads the latest ratio from an assistant transcript line', () => {
    expect(qoderCnContextPercentageFromTranscriptLine(assistantLine(0.598545))).toBe(59.9)
    expect(qoderCnContextPercentageFromTranscriptLine(assistantLine(1.2))).toBe(100)
    expect(qoderCnContextPercentageFromTranscriptLine(assistantLine(-0.1))).toBe(0)
    expect(qoderCnContextPercentageFromTranscriptLine('{"type":"user"}')).toBeNull()
    expect(qoderCnContextPercentageFromTranscriptLine('not json')).toBeNull()
  })

  it('reports initial, appended, split and rewritten transcript readings', async () => {
    const configDir = await mkdtemp(join(tmpdir(), 'qoder-context-watch-'))
    const watcherRef: { stop?: () => void } = {}
    try {
      const projectDir = join(configDir, 'projects', 'F--project')
      await mkdir(projectDir, { recursive: true })
      const transcript = join(projectDir, 'session-1.jsonl')
      await writeFile(transcript, `${assistantLine(0.5)}\n{"type":"user"}\n`)
      const seen: number[] = []
      const watcher = watchQoderCnContextUsage({
        configDir,
        sessionId: 'session-1',
        onPercentage: (percentage) => seen.push(percentage),
        now: () => 123,
        pollIntervalMs: 60000
      })
      watcherRef.stop = watcher.stop
      await watcher.poll()
      expect(seen).toEqual([50])

      await appendFile(transcript, `${assistantLine(0.598545)}\n`)
      await watcher.poll()
      expect(seen).toEqual([50, 59.9])

      const next = assistantLine(0.25)
      await appendFile(transcript, next.slice(0, 20))
      await watcher.poll()
      expect(seen).toEqual([50, 59.9])
      await appendFile(transcript, `${next.slice(20)}\n`)
      await watcher.poll()
      expect(seen).toEqual([50, 59.9, 25])

      await writeFile(transcript, `${assistantLine(0.75)}\n`)
      await watcher.poll()
      expect(seen).toEqual([50, 59.9, 25, 75])
      watcher.stop()
    } finally {
      watcherRef.stop?.()
      await rm(configDir, { recursive: true, force: true })
    }
  })
})
