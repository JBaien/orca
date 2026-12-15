import type { AcpDialect } from './acp-dialect'
import {
  qoderCnCanonicalModelName,
  qoderCnEffortChoices,
  qoderCnModelMetadata
} from '../../../shared/agent-session/options/catalog-providers/qoder-cn-model-metadata'

// `--list-models` names a built-in model only by its display name; the chat server accepts its key,
// listed as `<name>[ (default)]`. A name several models share stays unresolved.
export const QODER_CN_ACP_DIALECT: AcpDialect = {
  canonicalModelId: (model) => qoderCnCanonicalModelName(model.label),
  serverModelId: (value, listed) => {
    if (listed.filter((model) => model.id === value).length === 1) {
      return value
    }
    const target = qoderCnCanonicalModelName(value)
    const named = listed.filter((model) => qoderCnCanonicalModelName(model.label) === target)
    return named.length === 1 ? named[0].id : value
  },
  listedSelection: (saved, listed) => {
    if (!saved.model) {
      return null
    }
    const model = qoderCnCanonicalModelName(saved.model)
    if (model === saved.model || (listed.length > 0 && !listed.some((row) => row.id === model))) {
      return null
    }
    return { ...saved, model }
  },
  unlistedChatModel: (value, listed) => {
    const target = qoderCnCanonicalModelName(value)
    const named = listed.filter((model) => qoderCnCanonicalModelName(model.label) === target)
    return named.length === 1 ? { model: named[0].id, fastMode: 'false', thinking: 'false' } : null
  },
  modelEfforts: (model) => {
    const metadata = qoderCnModelMetadata(model.name)
    if (!metadata) {
      return undefined
    }
    return {
      efforts: qoderCnEffortChoices(metadata.efforts),
      ...(metadata.defaultEffort
        ? { defaultEffort: metadata.defaultEffort, declaredDefaultEffort: metadata.defaultEffort }
        : { declaredDefaultEffort: null })
    }
  }
}
