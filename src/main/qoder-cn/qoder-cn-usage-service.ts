import type {
  QoderCnUsageErrorCode,
  QoderCnUsageSnapshot
} from '../../shared/qoder-cn/qoder-cn-usage-types'
import { getQoderCnAccessToken } from './qoder-auth'
import { parseQoderCnUsageResponse } from './qoder-cn-usage-parsing'

export const QODER_CN_USAGE_URL = 'https://gateway.qoder.com.cn/sash/api/v2/me/usage'

const CACHE_TTL_MS = 30_000
const REQUEST_TIMEOUT_MS = 15_000

let cached: { snapshot: QoderCnUsageSnapshot; fetchedAt: number } | null = null
let inflight: Promise<QoderCnUsageSnapshot> | null = null

function errorSnapshot(error: string, errorCode: QoderCnUsageErrorCode): QoderCnUsageSnapshot {
  return { status: 'error', updatedAt: Date.now(), error, errorCode }
}

function sanitizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Unknown error'
  return message.length > 200 ? `${message.slice(0, 197)}...` : message
}

async function fetchUsageSnapshot(): Promise<QoderCnUsageSnapshot> {
  let token: string | null
  try {
    token = await getQoderCnAccessToken()
  } catch (error) {
    return errorSnapshot(sanitizeError(error), 'unexpected')
  }
  if (!token) {
    return { status: 'unauthenticated', updatedAt: Date.now() }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let response: Response
  try {
    response = await fetch(QODER_CN_USAGE_URL, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: controller.signal
    })
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'AbortError'
    return errorSnapshot(
      timedOut ? 'QoderCN usage request timed out' : 'QoderCN usage request failed',
      'network'
    )
  } finally {
    clearTimeout(timer)
  }
  if (response.status === 401 || response.status === 403) {
    return errorSnapshot('QoderCN login expired or unauthorized', 'auth')
  }
  if (!response.ok) {
    return errorSnapshot(`QoderCN usage request failed (${response.status})`, 'unexpected')
  }
  try {
    const body: unknown = await response.json()
    return parseQoderCnUsageResponse(body, Date.now())
  } catch (error) {
    return errorSnapshot(sanitizeError(error), 'unexpected')
  }
}

export function clearQoderCnUsageCache(): void {
  cached = null
  inflight = null
}

export async function getQoderCnUsage(options?: {
  force?: boolean
}): Promise<QoderCnUsageSnapshot> {
  const force = options?.force === true
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.snapshot
  }
  if (inflight) {
    return inflight
  }
  inflight = fetchUsageSnapshot()
    .then((snapshot) => {
      cached = { snapshot, fetchedAt: Date.now() }
      return snapshot
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}
