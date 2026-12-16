import { open, readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const INITIAL_CHUNK_BYTES = 64 * 1024
const INITIAL_SCAN_LIMIT_BYTES = 4 * 1024 * 1024
const READ_CHUNK_BYTES = 1024 * 1024
const MAX_PARTIAL_LINE_BYTES = 16 * 1024 * 1024

export type QoderCnContextUsageWatcher = {
  stop: () => void
  poll: () => Promise<void>
}

export function qoderCnContextPercentageFromTranscriptLine(line: string): number | null {
  const trimmed = line.trim()
  if (!trimmed) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(trimmed)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null
    }
    const message = (parsed as { message?: unknown }).message
    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      return null
    }
    const usage = (message as { usage?: unknown }).usage
    if (!usage || typeof usage !== 'object' || Array.isArray(usage)) {
      return null
    }
    const ratio = (usage as { context_usage_ratio?: unknown }).context_usage_ratio
    if (typeof ratio !== 'number' || !Number.isFinite(ratio)) {
      return null
    }
    return Math.round(Math.min(100, Math.max(0, ratio * 100)) * 10) / 10
  } catch {
    return null
  }
}

function percentageFromBufferLine(line: Buffer): number | null {
  let end = line.length
  if (end > 0 && line[end - 1] === 0x0d) {
    end -= 1
  }
  return end > 0
    ? qoderCnContextPercentageFromTranscriptLine(line.subarray(0, end).toString('utf8'))
    : null
}

async function readInitialPercentage(path: string, size: number): Promise<number | null> {
  if (size <= 0) {
    return null
  }
  const handle = await open(path, 'r')
  try {
    let position = size
    let scanned = 0
    const chunks: Buffer[] = []
    while (position > 0 && scanned < INITIAL_SCAN_LIMIT_BYTES) {
      const length = Math.min(INITIAL_CHUNK_BYTES, position, INITIAL_SCAN_LIMIT_BYTES - scanned)
      position -= length
      scanned += length
      const chunk = Buffer.alloc(length)
      const { bytesRead } = await handle.read(chunk, 0, length, position)
      if (bytesRead > 0) {
        chunks.unshift(chunk.subarray(0, bytesRead))
      }
    }
    const data = Buffer.concat(chunks)
    let segmentEnd = data.length
    for (let index = data.length - 1; index >= 0; index -= 1) {
      if (data[index] === 0x0a) {
        const percentage = percentageFromBufferLine(data.subarray(index + 1, segmentEnd))
        if (percentage !== null) {
          return percentage
        }
        segmentEnd = index
      }
    }
    if (position === 0 && segmentEnd > 0) {
      return percentageFromBufferLine(data.subarray(0, segmentEnd))
    }
    return null
  } finally {
    await handle.close()
  }
}

async function readAppendedPercentage(
  path: string,
  offset: number,
  size: number,
  partial: Buffer
): Promise<{ percentage: number | null; offset: number; partial: Buffer }> {
  const handle = await open(path, 'r')
  try {
    let position = offset
    const chunks: Buffer[] = partial.length ? [partial] : []
    while (position < size) {
      const length = Math.min(READ_CHUNK_BYTES, size - position)
      const chunk = Buffer.alloc(length)
      const { bytesRead } = await handle.read(chunk, 0, length, position)
      if (bytesRead <= 0) {
        break
      }
      position += bytesRead
      chunks.push(chunk.subarray(0, bytesRead))
    }
    const data = Buffer.concat(chunks)
    let percentage: number | null = null
    let segmentStart = 0
    for (let index = 0; index < data.length; index += 1) {
      if (data[index] === 0x0a) {
        const found = percentageFromBufferLine(data.subarray(segmentStart, index))
        if (found !== null) {
          percentage = found
        }
        segmentStart = index + 1
      }
    }
    let remainingPartial = Buffer.from(data.subarray(segmentStart))
    if (remainingPartial.length > MAX_PARTIAL_LINE_BYTES) {
      remainingPartial = remainingPartial.subarray(remainingPartial.length - MAX_PARTIAL_LINE_BYTES)
    }
    return { percentage, offset: position, partial: remainingPartial }
  } finally {
    await handle.close()
  }
}

function isMissingPathError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'ENOENT'
  )
}

/** Follows the CLI's transcript to report context usage when the protocol reports none. */
export function watchQoderCnContextUsage(input: {
  configDir: string
  sessionId: string
  onPercentage: (percentage: number, at: number) => void
  now?: () => number
  pollIntervalMs?: number
}): QoderCnContextUsageWatcher {
  const { configDir, sessionId, onPercentage } = input
  const now = input.now ?? Date.now
  const projectsDir = join(configDir, 'projects')
  const fileName = `${sessionId}.jsonl`
  const invalidSessionId =
    !sessionId || sessionId.includes('/') || sessionId.includes('\\') || sessionId.includes('..')
  let filePath: string | null = null
  let offset = 0
  let partial = Buffer.alloc(0)
  let lastPercentage: number | null = null
  let stopped = false
  let chain: Promise<void> = Promise.resolve()

  const locateTranscript = async (): Promise<string | null> => {
    let entries
    try {
      entries = await readdir(projectsDir, { withFileTypes: true })
    } catch {
      return null
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue
      }
      const candidate = join(projectsDir, entry.name, fileName)
      try {
        if ((await stat(candidate)).isFile()) {
          return candidate
        }
      } catch {
        // Another project folder may hold this session's transcript.
      }
    }
    return null
  }

  const emit = (percentage: number): void => {
    if (stopped || percentage === lastPercentage) {
      return
    }
    lastPercentage = percentage
    onPercentage(percentage, now())
  }

  const scan = async (): Promise<void> => {
    if (stopped) {
      return
    }
    try {
      if (!filePath) {
        filePath = await locateTranscript()
        if (!filePath) {
          return
        }
        offset = 0
        partial = Buffer.alloc(0)
      }
      let info
      try {
        info = await stat(filePath)
      } catch (error) {
        if (isMissingPathError(error)) {
          filePath = null
          offset = 0
          partial = Buffer.alloc(0)
          return
        }
        throw error
      }
      if (!info.isFile()) {
        return
      }
      if (offset === 0 || info.size < offset) {
        const percentage = await readInitialPercentage(filePath, info.size)
        if (stopped) {
          return
        }
        offset = info.size
        partial = Buffer.alloc(0)
        if (percentage !== null) {
          emit(percentage)
        }
        return
      }
      if (info.size === offset) {
        return
      }
      const appended = await readAppendedPercentage(filePath, offset, info.size, partial)
      if (stopped) {
        return
      }
      offset = appended.offset
      partial = appended.partial
      if (appended.percentage !== null) {
        emit(appended.percentage)
      }
    } catch {
      // Transient filesystem errors leave the last reported reading in place.
    }
  }

  const poll = (): Promise<void> => {
    if (stopped) {
      return Promise.resolve()
    }
    const next = chain.then(scan, scan).catch(() => {})
    chain = next
    return next
  }

  const timer = setInterval(() => {
    void poll()
  }, input.pollIntervalMs ?? 1500)
  timer.unref?.()
  if (!invalidSessionId) {
    void poll()
  }

  return {
    stop: () => {
      stopped = true
      clearInterval(timer)
    },
    poll: () => (invalidSessionId ? Promise.resolve() : poll())
  }
}

export function watchQoderCnSessionContextUsage(input: {
  agent: string
  env: Readonly<Record<string, string | undefined>>
  sessionId: string
  now?: () => number
  onPercentage: (percentage: number, at: number) => void
}): { stop: () => void } | null {
  if (input.agent !== 'qoder-cn') {
    return null
  }
  const configDir = input.env.QODERCN_CONFIG_DIR?.trim() || join(homedir(), '.qoder-cn')
  return watchQoderCnContextUsage({
    configDir,
    sessionId: input.sessionId,
    now: input.now,
    onPercentage: input.onPercentage
  })
}
