export type QoderAuthWasmInitInput = {
  module_or_path: WebAssembly.Module | BufferSource | Response | Promise<WebAssembly.Module>
}

export default function init(input?: QoderAuthWasmInitInput): Promise<unknown>

export function credential_storage_decrypt(payload: string, key: string): string
