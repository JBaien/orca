import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { acpStructuredAgentDefinition } from '../acp/session/acp-structured-agent-definitions'
import { acpStructuredLaunchPart } from '../acp/launch/acp-structured-launch-resolution'
import type { StructuredAgentLaunchBasis } from '../runtime/agent-session/launch/structured-agent-launch-composition'
import { SessionMcpTools } from '../mcp-servers/session-mcp-tools'
import { NO_LINKED_SKILLS } from '../native-chat/native-chat-skill-roots'
import { QODER_CN_LAUNCH_SPEC } from './qoder-cn-acp-launch-spec'

const tempDirs: string[] = []

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('QoderCN ACP launch options', () => {
  const resolveLaunch = async (options: Record<string, string>) => {
    const home = tempDir('qoder-cn-launch-home-')
    const stateDir = tempDir('qoder-cn-launch-state-')
    const cwd = join(home, 'workspace')
    mkdirSync(cwd, { recursive: true })
    const identity = {
      sessionId: 's1',
      workspaceId: 'w1',
      hostId: 'local',
      agent: 'qoder-cn' as const,
      providerHandle: null
    }
    const hostEnv = {
      HOME: home,
      USERPROFILE: home,
      PATH: '',
      QODERCN_CONFIG_DIR: join(home, '.qoder-cn')
    }
    const part = acpStructuredLaunchPart(QODER_CN_LAUNCH_SPEC, {
      savedSession: { hasProviderTurn: async () => false },
      resolveCommand: () => '/usr/local/bin/qoderclicn',
      resolveLaunchArgs: () => [],
      probeVersion: async () => ({ status: 'supported', version: '1.1.104' }),
      inheritedEnv: hostEnv,
      dataDirectory: stateDir
    })
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: acpStructuredLaunchPart reads only accountHome, providerHandleChain and options on record.
    const record = {
      accountHome: { variable: 'QODERCN_CONFIG_DIR', path: join(home, '.qoder-cn') },
      providerHandleChain: [],
      options
    } as never
    const basis: StructuredAgentLaunchBasis = {
      record,
      launchDirectory: async () => cwd,
      baseEnvironment: async () => ({ ...hostEnv }),
      launchEnv: () => ({}),
      environment: async () => ({ ...hostEnv }),
      visuals: async () => null,
      instructions: async () => null,
      toolServers: async () => SessionMcpTools.none,
      linkedSkills: async () => NO_LINKED_SKILLS,
      ownSkills: async () => [],
      linkedSkillsRefused: () => {},
      commandSettings: () => ({}),
      readOnly: null,
      toolFree: false,
      permissionMode: 'ask'
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the basis reads only these record fields.
    return (await part(basis, identity as never)).launch
  }

  it('passes the saved context window to qoderclicn and leaves model and effort to the session', async () => {
    const launch = await resolveLaunch({
      model: 'Qwen4-Max',
      effort: 'high',
      contextWindow: '400000'
    })
    expect(launch.args).toEqual(['--acp', '--context-window', '400000'])
    expect(launch.intendedOptions).toEqual({ model: 'Qwen4-Max', effort: 'high' })
    expect(
      acpStructuredAgentDefinition(QODER_CN_LAUNCH_SPEC).restingOptions.acceptsKey('contextWindow')
    ).toBe(true)
  })

  it('omits the flag for an absent or unsupported context window', async () => {
    expect((await resolveLaunch({})).args).toEqual(['--acp'])
    expect((await resolveLaunch({ contextWindow: '123' })).args).toEqual(['--acp'])
  })
})
