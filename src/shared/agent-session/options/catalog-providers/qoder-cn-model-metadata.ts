export const QODER_CN_CONTEXT_WINDOW_OPTION_ID = 'contextWindow'
export const QODER_CN_CONTEXT_WINDOWS = [200000, 400000, 1000000] as const
export const QODER_CN_DEFAULT_CONTEXT_WINDOW = 200000

export type QoderCnModelMetadata = {
  label: string
  efforts: readonly string[]
  defaultEffort: string | null
}

export const QODER_CN_CLI_MODEL_LABELS = [
  'Auto',
  'Qwen4-Max',
  'Qwen3.8-Max',
  'Qwen3.8-Flash',
  'MiniMax-M4',
  'Step-5',
  'DeepSeek-V4-Pro',
  'DeepSeek-Flash',
  'GLM-5.4',
  'GLM-5.3',
  'GLM-5.3-Flash',
  'Kimi-K3.1-Pro',
  'MiniMax-M3.1-Flash',
  'MiMo-V2.6-Pro'
] as const

const EFFORT_LABELS: Readonly<Record<string, string>> = {
  none: 'None',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
  max: 'Max'
}

const ALL_EFFORTS = ['none', 'low', 'medium', 'high', 'xhigh', 'max'] as const

const QODER_CN_MODELS: readonly QoderCnModelMetadata[] = [
  { label: 'Auto', efforts: [], defaultEffort: null },
  { label: 'Fast', efforts: [], defaultEffort: null },
  { label: 'Qwen4-Max', efforts: ['none', 'low', 'high', 'xhigh'], defaultEffort: 'xhigh' },
  {
    label: 'Qwen3.8-Max',
    efforts: ['none', 'low', 'medium', 'xhigh'],
    defaultEffort: 'xhigh'
  },
  {
    label: 'Qwen3.8-Flash',
    efforts: ['none', 'low', 'medium', 'xhigh'],
    defaultEffort: 'xhigh'
  },
  { label: 'MiniMax-M4', efforts: ALL_EFFORTS, defaultEffort: 'xhigh' },
  { label: 'Step-5', efforts: ALL_EFFORTS, defaultEffort: 'xhigh' },
  { label: 'DeepSeek-V4-Pro', efforts: ['none', 'high', 'max'], defaultEffort: 'high' },
  {
    label: 'DeepSeek-Flash',
    efforts: ['none', 'low', 'high', 'max'],
    defaultEffort: 'high'
  },
  { label: 'GLM-5.4', efforts: ['none', 'low', 'high', 'max'], defaultEffort: 'high' },
  { label: 'GLM-5.3', efforts: ['none', 'low', 'high', 'max'], defaultEffort: 'high' },
  { label: 'GLM-5.3-Flash', efforts: ['none', 'high', 'max'], defaultEffort: 'high' },
  {
    label: 'Kimi-K3.1-Pro',
    efforts: ['none', 'low', 'high', 'max'],
    defaultEffort: 'high'
  },
  { label: 'MiniMax-M3.1-Flash', efforts: ALL_EFFORTS, defaultEffort: 'xhigh' },
  {
    label: 'MiMo-V2.6-Pro',
    efforts: ['none', 'low', 'medium', 'high'],
    defaultEffort: 'high'
  },
  {
    label: 'Kimi-K2.8-Preview',
    efforts: ['none', 'low', 'high', 'max'],
    defaultEffort: 'high'
  }
]

const MODELS_BY_NAME = new Map(QODER_CN_MODELS.map((model) => [model.label.toLowerCase(), model]))

// ACP lists models by internal key with the display name alongside; saved chats may still carry a key.
const MODEL_LABELS_BY_KEY: Readonly<Record<string, string>> = {
  qmodel_latest: 'Qwen4-Max',
  qmodel_38max: 'Qwen3.8-Max',
  qfmodel: 'Qwen3.8-Flash',
  mmodel_latest: 'MiniMax-M4',
  jmodel: 'Step-5',
  dmodel: 'DeepSeek-V4-Pro',
  dfmodel: 'DeepSeek-Flash',
  gmodel_latest: 'GLM-5.4',
  gmodel: 'GLM-5.3',
  gfmodel: 'GLM-5.3-Flash',
  kmodel_latest: 'Kimi-K3.1-Pro',
  mmodel: 'MiniMax-M3.1-Flash',
  xmodel: 'MiMo-V2.6-Pro'
}

function stripQoderCnDefaultSuffix(name: string): string {
  return name.trim().replace(/\s+\(default\)$/i, '')
}

export function qoderCnModelMetadata(name: string): QoderCnModelMetadata | undefined {
  const normalized = stripQoderCnDefaultSuffix(name).toLowerCase()
  return MODELS_BY_NAME.get(normalized)
}

/** Orca-facing model id: the display name the static catalog lists, without its ` (default)` suffix. */
export function qoderCnCanonicalModelName(name: string): string {
  const trimmed = name.trim()
  const alias = MODEL_LABELS_BY_KEY[trimmed.toLowerCase()]
  if (alias) {
    return alias
  }
  const metadata = qoderCnModelMetadata(trimmed)
  return metadata ? metadata.label : stripQoderCnDefaultSuffix(trimmed)
}

export function qoderCnEffortChoices(
  efforts: readonly string[]
): { value: string; label: string }[] {
  return efforts.map((value) => ({ value, label: EFFORT_LABELS[value] ?? value }))
}

export function isQoderCnContextWindow(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    QODER_CN_CONTEXT_WINDOWS.some((allowed) => String(allowed) === value)
  )
}

export function qoderCnContextWindowChoices(): { value: string; label: string }[] {
  return QODER_CN_CONTEXT_WINDOWS.map((tokens) => ({
    value: String(tokens),
    label: tokens >= 1_000_000 ? `${tokens / 1_000_000}M` : `${tokens / 1000}K`
  }))
}
