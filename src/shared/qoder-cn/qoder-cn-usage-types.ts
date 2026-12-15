export type QoderCnQuota = {
  total: number
  used: number
  remaining: number
  unit: string
  percentage?: number
  detailUrl?: string
}

export type QoderCnOrgResourcePackage = {
  used: number
  remaining: number
  unit: string
  cap?: number
  percentage?: number
  available: boolean
}

export type QoderCnDedicatedResourcePackage = QoderCnQuota & {
  id?: string
  name?: string
  description?: string
  expiresAt?: number
  available?: boolean
  status?: string
  displayLabels?: string[]
}

export type QoderCnUsageErrorCode = 'auth' | 'network' | 'unexpected'

export type QoderCnUsageSnapshot =
  | {
      status: 'unauthenticated'
      updatedAt: number
    }
  | {
      status: 'ready'
      updatedAt: number
      userType?: string
      usageType?: string
      isQuotaExceeded: boolean
      totalUsagePercentage?: number
      expiresAt?: number
      refreshAt?: number
      upgradeUrl?: string
      isPlanQuotaProrated?: boolean
      planQuota: QoderCnQuota | null
      addOnQuota: QoderCnQuota | null
      orgResourcePackage: QoderCnOrgResourcePackage | null
      dedicatedResourcePackages: QoderCnDedicatedResourcePackage[]
    }
  | {
      status: 'error'
      updatedAt: number
      error: string
      errorCode: QoderCnUsageErrorCode
    }

export type QoderCnUsageRequestOptions = {
  force?: boolean
}
