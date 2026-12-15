import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'
import type {
  QoderCnUsageRequestOptions,
  QoderCnUsageSnapshot
} from '../../shared/qoder-cn/qoder-cn-usage-types'

export function registerQoderCnUsageHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle(
    'qoderCnUsage:get',
    async (_event, options?: QoderCnUsageRequestOptions): Promise<QoderCnUsageSnapshot> => {
      const { getQoderCnUsage } = await import('../qoder-cn/qoder-cn-usage-service')
      return getQoderCnUsage({ force: options?.force === true })
    }
  )
}
