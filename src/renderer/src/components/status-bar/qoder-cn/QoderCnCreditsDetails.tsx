import React from 'react'
import { cn } from '@/lib/class-names'
import type { Translate } from '@/i18n/use-translate'
import {
  getDisplayedUsagePercentage,
  type UsagePercentageDisplay
} from '../../../../../shared/agent-usage/display/usage-percentage-display'
import type {
  QoderCnQuota,
  QoderCnUsageSnapshot
} from '../../../../../shared/qoder-cn/qoder-cn-usage-types'
import { formatUsagePercentageLabel } from '../usage/usage-percentage-label'

function formatAmount(value: number): string {
  if (!Number.isFinite(value)) {
    return '0'
  }
  const rounded = Math.round(value * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '')
}

function clampPercent(ratio: number | undefined): number {
  if (ratio === undefined || !Number.isFinite(ratio)) {
    return 0
  }
  return Math.min(100, Math.max(0, ratio * 100))
}

function unitLabel(unit: string, t: Translate): string {
  return unit === 'credits' ? t('qoderCnCredits.unitCredits', 'credits') : unit
}

function QuotaCard({
  title,
  quota,
  t,
  display,
  warning,
  muted = false
}: {
  title: string
  quota: QoderCnQuota
  t: Translate
  display: UsagePercentageDisplay
  warning?: string
  muted?: boolean
}): React.JSX.Element {
  const hasPercent = quota.percentage !== undefined && Number.isFinite(quota.percentage)
  const usedPercent = clampPercent(quota.percentage)
  const width = hasPercent ? getDisplayedUsagePercentage(usedPercent, display) : 0
  return (
    <div
      className={cn('rounded-md border border-border bg-secondary/40 p-2.5', muted && 'opacity-70')}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="truncate font-medium">{title}</span>
        {warning ? (
          <span className="shrink-0 text-[10px] font-medium text-status-warning-text">
            {warning}
          </span>
        ) : null}
      </div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className="text-lg leading-none font-semibold tabular-nums">
          {formatAmount(quota.remaining)}
        </span>
        <span className="text-[11px] text-muted-foreground tabular-nums">
          / {formatAmount(quota.total)} {unitLabel(quota.unit, t)}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-border">
        <div className="h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
        <span>
          {t('qoderCnCredits.used', 'Used')} {formatAmount(quota.used)}
        </span>
        {hasPercent ? <span>{formatUsagePercentageLabel(usedPercent, display, t)}</span> : null}
      </div>
    </div>
  )
}

export function errorMessage(errorCode: 'auth' | 'network' | 'unexpected', t: Translate): string {
  if (errorCode === 'auth') {
    return t('qoderCnCredits.errorAuth', 'QoderCN login expired. Sign in again with qodercli.')
  }
  if (errorCode === 'network') {
    return t(
      'qoderCnCredits.errorNetwork',
      'Could not reach QoderCN. Check your network connection.'
    )
  }
  return t('qoderCnCredits.errorUnexpected', 'Could not read QoderCN credits.')
}

export function ReadyDetails({
  snapshot,
  t,
  display
}: {
  snapshot: Extract<QoderCnUsageSnapshot, { status: 'ready' }>
  t: Translate
  display: UsagePercentageDisplay
}): React.JSX.Element {
  const org = snapshot.orgResourcePackage
  const orgQuota: QoderCnQuota | null = org
    ? {
        total: org.cap ?? org.used + org.remaining,
        used: org.used,
        remaining: org.remaining,
        unit: org.unit,
        ...(org.percentage !== undefined ? { percentage: org.percentage } : {})
      }
    : null
  return (
    <div className="space-y-2">
      {snapshot.planQuota ? (
        <QuotaCard
          title={t('qoderCnCredits.planTitle', 'Plan credits')}
          quota={snapshot.planQuota}
          t={t}
          display={display}
          warning={
            snapshot.isQuotaExceeded
              ? t('qoderCnCredits.quotaExceeded', 'Quota used up')
              : undefined
          }
        />
      ) : (
        <div className="rounded-md border border-dashed border-border p-2.5 text-[11px] text-muted-foreground">
          {t('qoderCnCredits.planUnavailable', 'No plan credit balance returned.')}
        </div>
      )}
      {snapshot.addOnQuota ? (
        <QuotaCard
          title={t('qoderCnCredits.addOnTitle', 'Add-on credits')}
          quota={snapshot.addOnQuota}
          t={t}
          display={display}
        />
      ) : (
        <div className="rounded-md border border-dashed border-border p-2.5">
          <div className="text-xs font-medium">
            {t('qoderCnCredits.addOnTitle', 'Add-on credits')}
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            {t('qoderCnCredits.addOnNotEnabledDescription', 'No add-on credit pack is active.')}
          </div>
        </div>
      )}
      {orgQuota ? (
        <QuotaCard
          title={t('qoderCnCredits.orgTitle', 'Organization resource pack')}
          quota={orgQuota}
          t={t}
          display={display}
          warning={!org?.available ? t('qoderCnCredits.orgUnavailable', 'Unavailable') : undefined}
        />
      ) : null}
      {snapshot.dedicatedResourcePackages.map((pkg, index) => (
        <QuotaCard
          key={pkg.id ?? `${pkg.name ?? 'dedicated'}-${index}`}
          title={
            pkg.name ?? pkg.id ?? t('qoderCnCredits.dedicatedTitle', 'Dedicated resource pack')
          }
          quota={pkg}
          t={t}
          display={display}
          muted={pkg.available === false}
          warning={
            pkg.available === false ? t('qoderCnCredits.orgUnavailable', 'Unavailable') : undefined
          }
        />
      ))}
    </div>
  )
}
