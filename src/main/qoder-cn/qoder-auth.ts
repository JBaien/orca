import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import init, { credential_storage_decrypt } from './qoder-auth-wasm-glue.mjs'
import { QODER_AUTH_WASM_BASE64 } from './qoder-auth-wasm-base64'

export function qoderCnConfigDir(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.QODERCN_CONFIG_DIR?.trim()
  return configured ? configured : join(homedir(), '.qoder-cn')
}

async function readTrimmedFile(path: string): Promise<string | null> {
  try {
    return (await readFile(path, 'utf8')).replace(/^\uFEFF/, '').trim()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null
    }
    throw error
  }
}

let wasmReady: Promise<void> | null = null

function ensureWasmReady(): Promise<void> {
  if (!wasmReady) {
    wasmReady = Promise.resolve()
      .then(() =>
        init({
          module_or_path: new WebAssembly.Module(Buffer.from(QODER_AUTH_WASM_BASE64, 'base64'))
        })
      )
      .then(() => undefined)
      .catch((error) => {
        wasmReady = null
        throw error
      })
  }
  return wasmReady
}

function extractAccessToken(decrypted: string): string | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(decrypted)
  } catch {
    throw new Error('QoderCN credential payload is not valid JSON')
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('QoderCN credential payload has an unexpected shape')
  }
  const record = parsed as Record<string, unknown>
  for (const key of ['security_oauth_token', 'access_token', 'token']) {
    const value = record[key]
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim()
    }
  }
  return null
}

export async function getQoderCnAccessToken(options?: {
  configDir?: string
}): Promise<string | null> {
  const configDir = options?.configDir ?? qoderCnConfigDir()
  const authDir = join(configDir, '.auth')
  const [encrypted, machineId] = await Promise.all([
    readTrimmedFile(join(authDir, 'user')),
    readTrimmedFile(join(authDir, 'machine_id'))
  ])
  if (!encrypted || !machineId) {
    return null
  }
  await ensureWasmReady()
  const decrypted = credential_storage_decrypt(encrypted, machineId.slice(0, 16))
  return extractAccessToken(decrypted)
}
