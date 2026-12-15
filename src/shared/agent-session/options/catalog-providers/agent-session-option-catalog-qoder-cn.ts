import { agentChoiceCliApply } from '../../../agent-launch/choices/agent-choice-cli-apply'
import type {
  AgentSessionOptionCatalog,
  CatalogModel,
  CatalogOption
} from './agent-session-option-catalog-types'
import {
  QODER_CN_CLI_MODEL_LABELS,
  QODER_CN_CONTEXT_WINDOW_OPTION_ID,
  QODER_CN_DEFAULT_CONTEXT_WINDOW,
  qoderCnContextWindowChoices,
  qoderCnEffortChoices,
  qoderCnModelMetadata
} from './qoder-cn-model-metadata'

const QODER_CN_EFFORT_APPLY = agentChoiceCliApply(
  'qoder-cn',
  [{ kind: 'value', names: ['--reasoning-effort'], lift: 'separate-and-long-equals' }],
  '--reasoning-effort'
)

const QODER_CN_CONTEXT_WINDOW: CatalogOption = {
  id: QODER_CN_CONTEXT_WINDOW_OPTION_ID,
  label: 'Context window',
  kind: {
    type: 'select',
    choices: qoderCnContextWindowChoices(),
    defaultValue: String(QODER_CN_DEFAULT_CONTEXT_WINDOW),
    defaultIsCliDefault: true
  },
  apply: agentChoiceCliApply(
    'qoder-cn',
    [{ kind: 'value', names: ['--context-window'], lift: 'separate-and-long-equals' }],
    '--context-window'
  )
}

function qoderCnModelOptions(label: string): CatalogOption[] {
  const metadata = qoderCnModelMetadata(label)
  const effort: CatalogOption | null =
    metadata && metadata.efforts.length > 0 && metadata.defaultEffort
      ? {
          id: 'effort',
          label: 'Reasoning effort',
          category: 'thought_level',
          kind: {
            type: 'select',
            choices: qoderCnEffortChoices(metadata.efforts),
            defaultValue: metadata.defaultEffort
          },
          apply: QODER_CN_EFFORT_APPLY
        }
      : null
  return effort ? [effort, QODER_CN_CONTEXT_WINDOW] : [QODER_CN_CONTEXT_WINDOW]
}

const QODER_CN_MODELS: CatalogModel[] = QODER_CN_CLI_MODEL_LABELS.map((label) => ({
  id: label,
  label,
  ...(label === 'Auto' ? { isDefault: true } : {}),
  options: qoderCnModelOptions(label)
}))

export const QODER_CN_SESSION_OPTION_CATALOG: AgentSessionOptionCatalog = {
  models: QODER_CN_MODELS,
  modelApply: agentChoiceCliApply(
    'qoder-cn',
    [{ kind: 'value', names: ['-m', '--model'], lift: 'separate-and-long-equals' }],
    '--model'
  ),
  unknownModelOptions: [QODER_CN_CONTEXT_WINDOW]
}
