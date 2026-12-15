import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'
import type {
  QoderCnUsageRequestOptions,
  QoderCnUsageSnapshot
} from '../../../shared/qoder-cn/qoder-cn-usage-types'

export const qoderCnUsageApi = {
  get: (options?: QoderCnUsageRequestOptions): Promise<QoderCnUsageSnapshot> =>
    ipcRenderer.invoke('qoderCnUsage:get', options)
} satisfies PreloadApi['qoderCnUsage']
