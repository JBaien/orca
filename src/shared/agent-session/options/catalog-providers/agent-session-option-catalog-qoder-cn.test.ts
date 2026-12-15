import { describe, expect, it } from 'vitest'
import { getAgentSessionOptionCatalog } from '../agent-session-option-catalog'
import {
  narrowStructuredLaunchSeedOptions,
  parseStructuredLaunchSeedOptions
} from '../../../native-chat/input/session-options/structured-launch-seed-options'
import { sourceControlActionOptions } from '../../../source-control/ai/recipes/source-control-action-options'
import { agentLaunchChoiceUpdates } from '../../../agent-launch/choices/agent-launch-choice-updates'
import { resolveAgentSessionOptionLaunch } from '../launch/agent-session-option-launch'
import { structuredLaunchSeedOptions } from '../../../native-chat/input/session-options/native-chat-session-option-defaults'

describe('QoderCN session option catalog', () => {
  it('lists CLI models with per-model efforts and a launch-time context window choice', () => {
    const catalog = getAgentSessionOptionCatalog('qoder-cn')
    expect(catalog?.models.map((model) => model.id)).toEqual([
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
    ])
    expect(catalog?.models.find((model) => model.id === 'Auto')?.options).toEqual([
      {
        id: 'contextWindow',
        label: 'Context window',
        kind: {
          type: 'select',
          choices: [
            { value: '200000', label: '200K' },
            { value: '400000', label: '400K' },
            { value: '1000000', label: '1M' }
          ],
          defaultValue: '200000',
          defaultIsCliDefault: true
        },
        apply: expect.objectContaining({ cli: expect.any(Array) })
      }
    ])
    const qwen = catalog?.models.find((model) => model.id === 'Qwen4-Max')
    expect(qwen?.options.map((option) => option.id)).toEqual(['effort', 'contextWindow'])
    expect(qwen?.options[0]).toMatchObject({
      id: 'effort',
      category: 'thought_level',
      kind: {
        type: 'select',
        defaultValue: 'xhigh',
        choices: [
          { value: 'none', label: 'None' },
          { value: 'low', label: 'Low' },
          { value: 'high', label: 'High' },
          { value: 'xhigh', label: 'Extra high' }
        ]
      }
    })
    expect(
      catalog?.models.find((model) => model.id === 'DeepSeek-V4-Pro')?.options[0]?.kind
    ).toMatchObject({ type: 'select', defaultValue: 'high' })
    expect(catalog?.unknownModelOptions?.map((option) => option.id)).toEqual(['contextWindow'])
  })

  it('emits launch flags for model, effort, and context window', () => {
    const catalog = getAgentSessionOptionCatalog('qoder-cn')
    expect(catalog?.modelApply.launchArgs?.('Qwen4-Max')).toEqual(['--model', 'Qwen4-Max'])
    const qwen = catalog?.models.find((model) => model.id === 'Qwen4-Max')
    expect(qwen?.options[0]?.apply.launchArgs?.('xhigh')).toEqual(['--reasoning-effort', 'xhigh'])
    expect(qwen?.options[1]?.apply.launchArgs?.('400000')).toEqual(['--context-window', '400000'])
  })

  it('routes context window to chats and terminals and keeps it through launch seeds', () => {
    expect(
      sourceControlActionOptions('qoder-cn', 'Auto').map(({ option, route }) => ({
        id: option.id,
        route
      }))
    ).toEqual([{ id: 'contextWindow', route: null }])
    expect(
      sourceControlActionOptions('qoder-cn', 'Qwen4-Max').map(({ option }) => option.id)
    ).toEqual(['effort', 'contextWindow'])

    expect(
      narrowStructuredLaunchSeedOptions({
        model: 'Qwen4-Max',
        effort: 'high',
        contextWindow: '400000',
        ignored: 'value'
      })
    ).toEqual({ model: 'Qwen4-Max', effort: 'high', contextWindow: '400000' })
    expect(
      parseStructuredLaunchSeedOptions({ model: 'Qwen4-Max', contextWindow: '1000000' })
    ).toEqual({ model: 'Qwen4-Max', contextWindow: '1000000' })
  })

  it('resolves launch options for terminals and keeps contextWindow through settings edits', () => {
    const launch = resolveAgentSessionOptionLaunch(
      'qoder-cn',
      { model: 'Qwen4-Max', effort: 'high', contextWindow: '400000' },
      [],
      false
    )
    expect(launch.args).toEqual([
      '--model',
      'Qwen4-Max',
      '--reasoning-effort',
      'high',
      '--context-window',
      '400000'
    ])
    expect(launch.appliedValues).toEqual({
      model: 'Qwen4-Max',
      effort: 'high',
      contextWindow: '400000'
    })
    expect(
      resolveAgentSessionOptionLaunch('qoder-cn', { model: 'DeepSeek-V4-Pro' }, [], false).args
    ).toEqual(['--model', 'DeepSeek-V4-Pro'])
    expect(
      resolveAgentSessionOptionLaunch(
        'qoder-cn',
        { model: 'Qwen4-Max', effort: 'high', contextWindow: '123' },
        [],
        false
      ).args
    ).toEqual(['--model', 'Qwen4-Max', '--reasoning-effort', 'high'])

    const saved = agentLaunchChoiceUpdates({}, 'qoder-cn', {
      patch: { model: 'Qwen4-Max', options: { effort: 'high', contextWindow: '400000' } }
    })
    expect(saved.agentLaunchChoices?.['qoder-cn']).toEqual({
      model: 'Qwen4-Max',
      options: { effort: 'high', contextWindow: '400000' }
    })
    expect(saved.agentDefaultArgs?.['qoder-cn']).toBe('')

    const switched = agentLaunchChoiceUpdates(saved, 'qoder-cn', {
      patch: { model: 'DeepSeek-V4-Pro' }
    })
    expect(switched.agentLaunchChoices?.['qoder-cn']).toEqual({
      model: 'DeepSeek-V4-Pro',
      options: { contextWindow: '400000' }
    })

    expect(
      structuredLaunchSeedOptions({ agentLaunchChoices: saved.agentLaunchChoices }, 'qoder-cn')
    ).toEqual({
      model: 'Qwen4-Max',
      effort: 'high',
      contextWindow: '400000',
      permissionMode: 'ask'
    })

    const lifted = agentLaunchChoiceUpdates({}, 'qoder-cn', {
      userArgs: '--context-window 1000000'
    })
    expect(lifted.agentLaunchChoices?.['qoder-cn']).toEqual({
      options: { contextWindow: '1000000' }
    })
    expect(lifted.agentDefaultArgs?.['qoder-cn']).toBe('')
  })
})
