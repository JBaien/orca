import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Coins, RotateCw } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type {
  QoderCnQuota,
  QoderCnUsageSnapshot
} from '../../../../../shared/qoder-cn/qoder-cn-usage-types'
import { STATUS_BAR_CONTEXT_MENU_EXEMPT_PROPS } from '../composition/status-bar-context-menu-policy'

const POLL_INTERVAL_MS = 5 * 60 * 1000

function formatAmount(value: number): string {
  if (!Number.isFinite(value)) {
    return '0'
  }
  const rounded = Math.round(value * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '')
}

function formatPercent(ratio: number | undefined): string | null {
  if (ratio === undefined || !Number.isFinite(ratio)) {
    return null
  }
  const percent = Math.round(ratio * 1000) / 10
  return `${percent}%`
}

function formatRemainingPercent(remaining: number, total: number): string {
  if (!Number.isFinite(remaining) || !Number.isFinite(total) || total <= 0) {
    return '0%'
  }
  const ratio = Math.min(1, Math.max(0, remaining / total))
  return `${Math.round(ratio * 100)}%`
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
  warning,
  muted = false
}: {
  title: string
  quota: QoderCnQuota
  t: Translate
  warning?: string
  muted?: boolean
}): React.JSX.Element {
  const percent = formatPercent(quota.percentage)
  const width = clampPercent(quota.percentage)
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
        {percent ? (
          <span>{t('qoderCnCredits.usedPercent', '{{percent}} used', { percent })}</span>
        ) : null}
      </div>
    </div>
  )
}

function errorMessage(errorCode: 'auth' | 'network' | 'unexpected', t: Translate): string {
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

function ReadyDetails({
  snapshot,
  t
}: {
  snapshot: Extract<QoderCnUsageSnapshot, { status: 'ready' }>
  t: Translate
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
          muted={pkg.available === false}
          warning={
            pkg.available === false ? t('qoderCnCredits.orgUnavailable', 'Unavailable') : undefined
          }
        />
      ))}
    </div>
  )
}

export const QoderCnCreditsSegment = React.memo(
  function QoderCnCreditsSegment(): React.JSX.Element | null {
    const t = useTranslate()
    const [snapshot, setSnapshot] = useState<QoderCnUsageSnapshot | null>(null)
    const [refreshing, setRefreshing] = useState(false)
    const [open, setOpen] = useState(false)
    const mountedRef = useRef(true)
    const requestIdRef = useRef(0)

    const load = useCallback(async (force: boolean): Promise<void> => {
      const requestId = ++requestIdRef.current
      if (force) {
        setRefreshing(true)
      }
      try {
        const next = await window.api.qoderCnUsage.get({ force })
        if (mountedRef.current && requestId === requestIdRef.current) {
          setSnapshot(next)
        }
      } catch {
        if (mountedRef.current && requestId === requestIdRef.current) {
          setSnapshot({
            status: 'error',
            updatedAt: Date.now(),
            error: 'IPC request failed',
            errorCode: 'unexpected'
          })
        }
      } finally {
        if (mountedRef.current && requestId === requestIdRef.current) {
          setRefreshing(false)
        }
      }
    }, [])

    useEffect(() => {
      mountedRef.current = true
      void load(false)
      const timer = setInterval(() => {
        if (document.visibilityState === 'visible') {
          void load(false)
        }
      }, POLL_INTERVAL_MS)
      const onVisibilityChange = (): void => {
        if (document.visibilityState === 'visible') {
          void load(false)
        }
      }
      document.addEventListener('visibilitychange', onVisibilityChange)
      return () => {
        mountedRef.current = false
        clearInterval(timer)
        document.removeEventListener('visibilitychange', onVisibilityChange)
      }
    }, [load])

    if (!snapshot || snapshot.status === 'unauthenticated') {
      return null
    }

    const ready = snapshot.status === 'ready' ? snapshot : null
    const plan = ready?.planQuota ?? null
    const addOn = ready?.addOnQuota ?? null
    const org = ready?.orgResourcePackage ?? null
    const triggerLabel =
      snapshot.status === 'ready'
        ? t('qoderCnCredits.ariaLabel', 'QoderCN remaining credits')
        : `${t('qoderCnCredits.ariaLabel', 'QoderCN remaining credits')}: ${t('qoderCnCredits.errorShort', 'Unable to load credits')}`
    const updatedTime = new Date(snapshot.updatedAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    })

    return (
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          if (nextOpen) {
            void load(false)
          }
        }}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                type="button"
                data-qoder-cn-credits-trigger=""
                {...STATUS_BAR_CONTEXT_MENU_EXEMPT_PROPS}
                aria-label={triggerLabel}
                className="relative inline-flex items-center gap-1.5 cursor-pointer rounded px-1 py-0.5 hover:bg-accent/70"
              >
                <Coins
                  className={cn(
                    'size-3',
                    snapshot.status === 'error'
                      ? 'text-status-warning-text'
                      : 'text-muted-foreground'
                  )}
                />
                <span className="text-[11px] font-medium text-muted-foreground">QoderCN</span>
                {snapshot.status === 'ready' ? (
                  <>
                    <span className="text-[11px] tabular-nums">
                      <span className="text-muted-foreground">
                        {t('qoderCnCredits.planShort', 'Plan')}{' '}
                      </span>
                      <span className="text-foreground">
                        {plan
                          ? formatRemainingPercent(plan.remaining, plan.total)
                          : t('qoderCnCredits.unavailable', 'N/A')}
                      </span>
                    </span>
                    <span className="text-muted-foreground/50" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[11px] tabular-nums">
                      <span className="text-muted-foreground">
                        {t('qoderCnCredits.addOnShort', 'Add-on')}{' '}
                      </span>
                      <span className={addOn ? 'text-foreground' : 'text-muted-foreground/80'}>
                        {addOn
                          ? formatRemainingPercent(addOn.remaining, addOn.total)
                          : t('qoderCnCredits.addOnNotEnabled', 'Not enabled')}
                      </span>
                    </span>
                    {org ? (
                      <>
                        <span className="text-muted-foreground/50" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[11px] tabular-nums">
                          <span className="text-muted-foreground">
                            {t('qoderCnCredits.orgShort', 'Org pack')}{' '}
                          </span>
                          <span className="text-foreground">
                            {formatRemainingPercent(
                              org.remaining,
                              org.cap ?? org.used + org.remaining
                            )}
                          </span>
                        </span>
                      </>
                    ) : null}
                  </>
                ) : (
                  <span className="text-[11px] text-status-warning-text">
                    {t('qoderCnCredits.errorShort', 'Unable to load credits')}
                  </span>
                )}
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={6}>
            {t('qoderCnCredits.tooltip', 'QoderCN credit balances')}
          </TooltipContent>
        </Tooltip>
        <PopoverContent
          side="top"
          align="start"
          sideOffset={8}
          {...STATUS_BAR_CONTEXT_MENU_EXEMPT_PROPS}
          className="w-80 max-w-[calc(100vw-2rem)] p-3"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium">
                {t('qoderCnCredits.title', 'QoderCN remaining credits')}
              </div>
              <div className="mt-0.5 text-[10px] text-muted-foreground tabular-nums">
                {t('qoderCnCredits.updatedAt', 'Updated {{time}}', { time: updatedTime })}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={refreshing}
              aria-label={t('qoderCnCredits.refresh', 'Refresh')}
              className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent/70 hover:text-foreground disabled:cursor-default disabled:opacity-60"
            >
              <RotateCw className={cn('size-3', refreshing && 'animate-spin')} />
            </button>
          </div>
          <div className="mt-3">
            {snapshot.status === 'error' ? (
              <div className="rounded-md border border-border bg-secondary/40 p-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-status-warning-text" />
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs">{errorMessage(snapshot.errorCode, t)}</div>
                    <div className="text-[10px] break-words text-muted-foreground">
                      {snapshot.error}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void load(true)}
                  disabled={refreshing}
                  className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded border border-border px-2 py-1 text-[11px] hover:bg-accent/70 disabled:cursor-default disabled:opacity-60"
                >
                  <RotateCw className={cn('size-3', refreshing && 'animate-spin')} />
                  {t('qoderCnCredits.retry', 'Retry')}
                </button>
              </div>
            ) : ready ? (
              <ReadyDetails snapshot={ready} t={t} />
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
    )
  }
)
