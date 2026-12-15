import { describe, expect, it } from 'vitest'
import type { ModelInfo, SessionConfigOption } from '../generated/acp-protocol.generated'
import { AcpStructuredOptions } from '../options/acp-structured-options'
import type { AcpStructuredSession } from '../session/acp-structured-session-contract'
import { applyAcpMessageOptions } from '../turns/acp-message-execution-options'
import {
  parseQoderCnModelListing,
  QODER_CN_LAUNCH_SPEC
} from '../../qoder-cn/qoder-cn-acp-launch-spec'
import { QODER_CN_ACP_DIALECT } from './qoder-cn-dialect'

describe('QODER_CN_ACP_DIALECT model selection', () => {
  type Choice = { value: string; name: string }
  // qoder-cli's ACP model select: values are model keys, names are display names.
  const builtIn: Choice[] = [
    { value: 'auto', name: 'Auto (default)' },
    { value: 'minimax-m4', name: 'MiniMax-M4' }
  ]

  /** The `session/set_config_option` writes a send makes; qoder rejects values it does not list. */
  const sendTo = async (current: string, choices: Choice[], model: string): Promise<string[]> => {
    const options = new AcpStructuredOptions(QODER_CN_LAUNCH_SPEC.dialect)
    const select: SessionConfigOption = {
      type: 'select',
      id: 'model',
      name: 'Model',
      category: 'model',
      currentValue: current,
      options: choices
    }
    options.adoptSession({ configOptions: [select] }, 'new')
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: option application reads only spec and options
    const session = { spec: QODER_CN_LAUNCH_SPEC, options } as AcpStructuredSession
    const sent: string[] = []
    await applyAcpMessageOptions(
      session,
      { model },
      async (key, value) => {
        const write = options.write(key, value)
        if (write?.method !== 'config' || !choices.some((c) => c.value === write.value)) {
          throw new Error(`Invalid value for config option ${key}: ${value}`)
        }
        sent.push(`${write.configId}=${write.value}`)
      },
      () => true
    )
    return sent
  }

  it('sends a model picked from `--list-models` as the key the chat server lists', async () => {
    // `--list-models` prints built-in models by display name only.
    const picks = parseQoderCnModelListing('MODEL\nAuto\nMiniMax-M4\n').map((model) => model.id)
    expect(picks).toEqual(['Auto', 'MiniMax-M4'])

    expect(await sendTo('auto', builtIn, 'MiniMax-M4')).toEqual(['model=minimax-m4'])
    expect(await sendTo('minimax-m4', builtIn, 'Auto')).toEqual(['model=auto'])
    expect(await sendTo('auto', builtIn, 'Auto')).toEqual([])
  })

  it('sends a listed key as is, even when another model has that name', async () => {
    const choices = [...builtIn, { value: 'MiniMax-M4', name: 'MiniMax-M4 (custom)' }]
    expect(await sendTo('auto', choices, 'MiniMax-M4')).toEqual(['model=MiniMax-M4'])
    expect(await sendTo('auto', choices, 'minimax-m4')).toEqual(['model=minimax-m4'])
  })

  it('leaves a name several listed models share, or that no model has, for qoder to refuse', async () => {
    const shared = [...builtIn, { value: 'byok-minimax', name: 'MiniMax-M4' }]
    await expect(sendTo('auto', shared, 'MiniMax-M4')).rejects.toThrow(
      'Invalid value for config option model: MiniMax-M4'
    )
    await expect(sendTo('auto', builtIn, 'gone-model')).rejects.toThrow(
      'Invalid value for config option model: gone-model'
    )
  })

  it('advertises per-model reasoning efforts from built-in metadata', () => {
    expect(
      QODER_CN_LAUNCH_SPEC.dialect.modelEfforts?.({
        modelId: 'qmodel_latest',
        name: 'Qwen4-Max'
      })
    ).toEqual({
      efforts: [
        { value: 'none', label: 'None' },
        { value: 'low', label: 'Low' },
        { value: 'high', label: 'High' },
        { value: 'xhigh', label: 'Extra high' }
      ],
      defaultEffort: 'xhigh',
      declaredDefaultEffort: 'xhigh'
    })
    expect(
      QODER_CN_LAUNCH_SPEC.dialect.modelEfforts?.({ modelId: 'auto', name: 'Auto (default)' })
    ).toEqual({ efforts: [], declaredDefaultEffort: null })
    expect(
      QODER_CN_LAUNCH_SPEC.dialect.modelEfforts?.({ modelId: 'future', name: 'Future-Model' })
    ).toBeUndefined()
  })

  it('lists canonical display model ids and maps their writes back to server keys', () => {
    const rawChoices = [
      { value: 'auto', name: 'Auto (default)' },
      { value: 'qmodel_latest', name: 'Qwen4-Max' },
      { value: 'xmodel', name: 'MiMo-V2.6-Pro' }
    ]
    const availableModels: ModelInfo[] = [
      { modelId: 'auto', name: 'Auto (default)' },
      { modelId: 'qmodel_latest', name: 'Qwen4-Max' },
      { modelId: 'xmodel', name: 'MiMo-V2.6-Pro' }
    ]
    const options = new AcpStructuredOptions(QODER_CN_ACP_DIALECT)
    options.adoptSession(
      {
        configOptions: [
          {
            type: 'select',
            id: 'model',
            name: 'Model',
            category: 'model',
            currentValue: 'xmodel',
            options: rawChoices
          },
          {
            type: 'select',
            id: 'reasoning_effort',
            name: 'Reasoning effort',
            category: 'thought_level',
            currentValue: 'high',
            options: ['none', 'low', 'medium', 'high'].map((value) => ({ value, name: value }))
          }
        ],
        models: { currentModelId: 'xmodel', availableModels }
      },
      'new'
    )
    const menu = options.read()
    expect(menu.current).toMatchObject({ model: 'MiMo-V2.6-Pro', effort: 'high' })
    expect(menu.models.map((model) => model.id)).toEqual(['Auto', 'Qwen4-Max', 'MiMo-V2.6-Pro'])
    const mimo = menu.models.find((model) => model.id === 'MiMo-V2.6-Pro')
    expect(mimo).toMatchObject({
      efforts: [
        { value: 'none', label: 'None' },
        { value: 'low', label: 'Low' },
        { value: 'medium', label: 'Medium' },
        { value: 'high', label: 'High' }
      ],
      defaultEffort: 'high'
    })
    expect(menu.models.find((model) => model.id === 'Qwen4-Max')?.defaultEffort).toBe('xhigh')
    expect(options.write('model', 'Qwen4-Max')).toEqual({
      method: 'config',
      configId: 'model',
      value: 'qmodel_latest'
    })
    expect(options.write('model', 'qmodel_latest')).toEqual({
      method: 'config',
      configId: 'model',
      value: 'qmodel_latest'
    })
  })

  it('migrates a legacy saved server key to its display id when listed', () => {
    const listed = [
      { id: 'Auto', label: 'Auto', isDefault: true, efforts: [] },
      { id: 'MiMo-V2.6-Pro', label: 'MiMo-V2.6-Pro', isDefault: false, efforts: [] }
    ]
    expect(QODER_CN_ACP_DIALECT.listedSelection?.({ model: 'xmodel' }, listed)).toEqual({
      model: 'MiMo-V2.6-Pro'
    })
    expect(QODER_CN_ACP_DIALECT.listedSelection?.({ model: 'gone' }, listed)).toBeNull()
  })
})
