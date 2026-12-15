import {
  SessionConfigSelectGroupSchema,
  SessionConfigSelectOptionSchema,
  type SessionConfigOption,
  type SessionConfigSelectOption,
  type SessionModelState
} from '../generated/acp-protocol.generated'
import type { AcpDialect } from '../acp-dialects/acp-dialect'
import { isAgentSessionInteractionMode } from '../../../shared/agent-session/options/permissions/agent-session-interaction-mode'

type SelectOption = Extract<SessionConfigOption, { type: 'select' }>

type GroupedSelectChoice = SessionConfigSelectOption & { groupName?: string }

function acpGroupedSelectChoices(option: SelectOption): GroupedSelectChoice[] {
  const choices: GroupedSelectChoice[] = []
  for (const entry of option.options) {
    const group = SessionConfigSelectGroupSchema.safeParse(entry)
    if (group.success) {
      choices.push(
        ...group.data.options.map((choice) => ({ ...choice, groupName: group.data.name }))
      )
      continue
    }
    const choice = SessionConfigSelectOptionSchema.safeParse(entry)
    if (choice.success) {
      choices.push(choice.data)
    }
  }
  return choices
}

export function acpSelectChoices(option: SelectOption): SessionConfigSelectOption[] {
  return acpGroupedSelectChoices(option).map(({ groupName: _groupName, ...choice }) => choice)
}

type ListedModelChoice = { id: string; label: string; description?: string }

function uniqueListedModels(rows: readonly ListedModelChoice[]): ListedModelChoice[] {
  const byId = new Map<string, ListedModelChoice>()
  for (const row of rows) {
    const existing = byId.get(row.id)
    if (!existing || (!existing.description && row.description)) {
      byId.set(row.id, row)
    }
  }
  return [...byId.values()]
}

function disambiguateGroupedModelLabels(
  choices: readonly GroupedSelectChoice[]
): ListedModelChoice[] {
  const nameCounts = new Map<string, number>()
  for (const choice of choices) {
    nameCounts.set(choice.name, (nameCounts.get(choice.name) ?? 0) + 1)
  }
  return choices.map((choice) => ({
    id: choice.value,
    label:
      choice.groupName && (nameCounts.get(choice.name) ?? 0) > 1
        ? `${choice.name} (${choice.groupName})`
        : choice.name,
    ...(choice.description ? { description: choice.description } : {})
  }))
}

function rawListedModels(
  modelOption: SelectOption | null,
  models: SessionModelState | null
): ListedModelChoice[] {
  return uniqueListedModels(
    modelOption
      ? disambiguateGroupedModelLabels(acpGroupedSelectChoices(modelOption))
      : (models?.availableModels.map((model) => ({
          id: model.modelId,
          label: model.name,
          ...(model.description ? { description: model.description } : {})
        })) ?? [])
  )
}

/** The server's own listed model values, before any Orca-facing id mapping. */
export function acpRawListedModels(
  modelOption: SelectOption | null,
  models: SessionModelState | null
): ListedModelChoice[] {
  return rawListedModels(modelOption, models)
}

/** Whether the server itself lists this exact model value, before any Orca-facing mapping. */
export function acpListsRawModelId(
  modelOption: SelectOption | null,
  models: SessionModelState | null,
  value: string
): boolean {
  return rawListedModels(modelOption, models).some((row) => row.id === value)
}

function canonicalizeListedRows(
  rows: readonly ListedModelChoice[],
  canonicalModelId: NonNullable<AcpDialect['canonicalModelId']>
): ListedModelChoice[] {
  const canonicals = rows.map((row) => canonicalModelId(row))
  const counts = new Map<string, number>()
  for (const canonical of canonicals) {
    counts.set(canonical, (counts.get(canonical) ?? 0) + 1)
  }
  // A name several models share stays under their server ids so a pick of that name is refused.
  return rows.map((row, index) => ({
    ...row,
    id: counts.get(canonicals[index]!) === 1 ? canonicals[index]! : row.id
  }))
}

/** The model select's choices, or the legacy model list when the agent offers no select. */
export function acpListedModels(
  modelOption: SelectOption | null,
  models: SessionModelState | null,
  dialect?: Pick<AcpDialect, 'canonicalModelId'>
): ListedModelChoice[] {
  const rows = rawListedModels(modelOption, models)
  return dialect?.canonicalModelId
    ? uniqueListedModels(canonicalizeListedRows(rows, dialect.canonicalModelId))
    : rows
}

/** The Orca-facing id a raw current model value names, when the dialect maps listed ids. */
export function acpCanonicalCurrentModelId(
  modelOption: SelectOption | null,
  models: SessionModelState | null,
  dialect: Pick<AcpDialect, 'canonicalModelId'> | undefined,
  value: string | undefined
): string | undefined {
  if (!value || !dialect?.canonicalModelId) {
    return value
  }
  const raw = rawListedModels(modelOption, models)
  const index = raw.findIndex((row) => row.id === value)
  return index !== -1 ? canonicalizeListedRows(raw, dialect.canonicalModelId)[index]!.id : value
}

/** The options with a mode the agent reported apart from them; null when it lists no mode select. */
export function acpWithCurrentMode(
  options: readonly SessionConfigOption[],
  modeId: string
): SessionConfigOption[] | null {
  const isMode = (option: SessionConfigOption): option is SelectOption =>
    option.category === 'mode' && option.type === 'select'
  return options.some(isMode)
    ? options.map((option) => (isMode(option) ? { ...option, currentValue: modeId } : option))
    : null
}

export function acpSelectByCategory(
  options: readonly SessionConfigOption[],
  category: string
): SelectOption | null {
  const option = options.find((entry) =>
    category === 'model'
      ? entry.type === 'select' && (entry.category === category || entry.id === 'model')
      : entry.category === category
  )
  return option?.type === 'select' ? option : null
}

/** An agent may list an on/off thinking switch beside its effort levels; effort is the longer menu. */
export function acpSelectById(
  options: readonly SessionConfigOption[],
  id: string | undefined
): SelectOption | null {
  const option = id ? options.find((entry) => entry.id === id) : undefined
  return option?.type === 'select' ? option : null
}

export function acpEffortOption(options: readonly SessionConfigOption[]): SelectOption | null {
  let effort: SelectOption | null = null
  for (const option of options) {
    if (
      option.category === 'thought_level' &&
      option.type === 'select' &&
      (!effort || acpSelectChoices(option).length > acpSelectChoices(effort).length)
    ) {
      effort = option
    }
  }
  return effort
}

/** The agent's own mode value for Orca's interaction mode, when its mode select offers it. */
export function acpInteractionModeValue(
  interactionModes: AcpDialect['interactionModes'],
  modeOption: SelectOption | null,
  value: string
): string | null {
  const native = isAgentSessionInteractionMode(value) ? interactionModes?.[value] : undefined
  return native &&
    modeOption &&
    acpSelectChoices(modeOption).some((choice) => choice.value === native)
    ? native
    : null
}
