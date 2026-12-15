import type {
  QoderCnDedicatedResourcePackage,
  QoderCnOrgResourcePackage,
  QoderCnQuota,
  QoderCnUsageSnapshot
} from '../../shared/qoder-cn/qoder-cn-usage-types'

type JsonRecord = Record<string, unknown>

function asRecord(value: unknown): JsonRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : null
}

function pick(record: JsonRecord, ...keys: string[]): unknown {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) {
      return record[key]
    }
  }
  return undefined
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function asString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined
  }
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

function asStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined
  }
  const strings = value.map(asString).filter((item): item is string => item !== undefined)
  return strings.length > 0 ? strings : undefined
}

function defaultPercentage(total: number, used: number): number | undefined {
  return total > 0 ? used / total : undefined
}

function parseQuota(raw: unknown): QoderCnQuota | null {
  const record = asRecord(raw)
  if (!record) {
    return null
  }
  const totalRaw = asNumber(record.total)
  const usedRaw = asNumber(record.used)
  const remainingRaw = asNumber(record.remaining)
  if (totalRaw === undefined && usedRaw === undefined && remainingRaw === undefined) {
    return null
  }
  const total =
    totalRaw ?? (usedRaw !== undefined && remainingRaw !== undefined ? usedRaw + remainingRaw : 0)
  const remaining = remainingRaw ?? Math.max(total - (usedRaw ?? 0), 0)
  const used = usedRaw ?? Math.max(total - remaining, 0)
  const percentage = asNumber(record.percentage) ?? defaultPercentage(total, used)
  const detailUrl = asString(pick(record, 'detailUrl', 'detail_url'))
  return {
    total,
    used,
    remaining,
    unit: asString(record.unit) ?? 'credits',
    ...(percentage !== undefined ? { percentage } : {}),
    ...(detailUrl ? { detailUrl } : {})
  }
}

function parseOrgResourcePackage(raw: unknown): QoderCnOrgResourcePackage | null {
  const record = asRecord(raw)
  if (!record) {
    return null
  }
  const cap = asNumber(pick(record, 'cap', 'total'))
  const usedRaw = asNumber(record.used)
  const remainingRaw = asNumber(record.remaining)
  if (cap === undefined && usedRaw === undefined && remainingRaw === undefined) {
    return null
  }
  const used = usedRaw ?? Math.max((cap ?? 0) - (remainingRaw ?? 0), 0)
  const remaining = remainingRaw ?? Math.max((cap ?? used) - used, 0)
  const percentage = asNumber(record.percentage) ?? (cap ? defaultPercentage(cap, used) : undefined)
  return {
    used,
    remaining,
    unit: asString(record.unit) ?? 'credits',
    ...(cap !== undefined ? { cap } : {}),
    ...(percentage !== undefined ? { percentage } : {}),
    available: asBoolean(record.available) ?? true
  }
}

function parseDedicatedResourcePackage(raw: unknown): QoderCnDedicatedResourcePackage | null {
  const record = asRecord(raw)
  const quota = parseQuota(record)
  if (!record || !quota) {
    return null
  }
  const id = asString(record.id)
  const name = asString(record.name)
  const description = asString(record.description)
  const expiresAt = asNumber(pick(record, 'expiresAt', 'expires_at'))
  const available = asBoolean(record.available)
  const status = asString(record.status)
  const displayLabels = asStringArray(pick(record, 'displayLabels', 'display_labels'))
  return {
    ...quota,
    ...(id ? { id } : {}),
    ...(name ? { name } : {}),
    ...(description ? { description } : {}),
    ...(expiresAt !== undefined ? { expiresAt } : {}),
    ...(available !== undefined ? { available } : {}),
    ...(status ? { status } : {}),
    ...(displayLabels ? { displayLabels } : {})
  }
}

function parseDedicatedPackages(raw: unknown): QoderCnDedicatedResourcePackage[] {
  if (!Array.isArray(raw)) {
    return []
  }
  return raw
    .map(parseDedicatedResourcePackage)
    .filter((item): item is QoderCnDedicatedResourcePackage => item !== null)
}

function hasUsageFields(record: JsonRecord): boolean {
  return (
    record.qoderUsage !== undefined ||
    pick(record, 'userQuota', 'user_quota', 'addOnQuota', 'add_on_quota') !== undefined ||
    pick(record, 'usageType', 'usage_type', 'totalUsagePercentage', 'total_usage_percentage') !==
      undefined
  )
}

function unwrapPayload(input: unknown): JsonRecord {
  const root = asRecord(input)
  if (!root) {
    throw new Error('QoderCN usage response must be a JSON object')
  }
  const data = asRecord(root.data)
  if (data && !hasUsageFields(root)) {
    return data
  }
  return root
}

export function parseQoderCnUsageResponse(input: unknown, updatedAt: number): QoderCnUsageSnapshot {
  const payload = unwrapPayload(input)
  const usage = asRecord(asRecord(payload.qoderUsage) ?? payload)
  if (!usage) {
    throw new Error('QoderCN usage response is empty')
  }
  const planQuota = parseQuota(pick(usage, 'userQuota', 'user_quota'))
  const addOnQuota = parseQuota(pick(usage, 'addOnQuota', 'add_on_quota'))
  const orgResourcePackage = parseOrgResourcePackage(
    pick(usage, 'orgResourcePackage', 'org_resource_package', 'sharedQuota', 'shared_quota')
  )
  const dedicatedResourcePackages = parseDedicatedPackages(
    pick(
      usage,
      'dedicatedResourcePackages',
      'dedicated_resource_packages',
      'dedicatedPackages',
      'dedicated_packages'
    )
  )
  if (!planQuota && !addOnQuota && !orgResourcePackage && dedicatedResourcePackages.length === 0) {
    throw new Error('QoderCN usage response contains no quota information')
  }
  const userType = asString(pick(usage, 'userType', 'user_type'))
  const usageType = asString(pick(usage, 'usageType', 'usage_type'))
  const isQuotaExceeded = asBoolean(pick(usage, 'isQuotaExceeded', 'is_quota_exceeded')) ?? false
  const totalUsagePercentage = asNumber(
    pick(usage, 'totalUsagePercentage', 'total_usage_percentage')
  )
  const expiresAt = asNumber(pick(usage, 'expiresAt', 'expires_at'))
  const refreshAt = asNumber(pick(usage, 'refreshAt', 'refresh_at'))
  const upgradeUrl = asString(pick(usage, 'upgradeUrl', 'upgrade_url'))
  const isPlanQuotaProrated = asBoolean(
    pick(usage, 'isPlanQuotaProrated', 'is_plan_quota_prorated')
  )
  return {
    status: 'ready',
    updatedAt,
    ...(userType ? { userType } : {}),
    ...(usageType ? { usageType } : {}),
    isQuotaExceeded,
    ...(totalUsagePercentage !== undefined ? { totalUsagePercentage } : {}),
    ...(expiresAt !== undefined ? { expiresAt } : {}),
    ...(refreshAt !== undefined ? { refreshAt } : {}),
    ...(upgradeUrl ? { upgradeUrl } : {}),
    ...(isPlanQuotaProrated !== undefined ? { isPlanQuotaProrated } : {}),
    planQuota,
    addOnQuota,
    orgResourcePackage,
    dedicatedResourcePackages
  }
}
