import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, RotateCw } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import {
  getDisplayedUsagePercentage,
  normalizeUsagePercentageDisplay,
  type UsagePercentageDisplay
} from '../../../../../shared/agent-usage/display/usage-percentage-display'
import type { QoderCnUsageSnapshot } from '../../../../../shared/qoder-cn/qoder-cn-usage-types'
import { normalizeStatusBarUsageMode } from '../../../../../shared/status-bar/status-bar-usage-mode'
import { STATUS_BAR_CONTEXT_MENU_EXEMPT_PROPS } from '../composition/status-bar-context-menu-policy'
import { ProviderIcon } from '../usage/provider-usage-panel'
import {
  formatBareUsagePercentage,
  formatUsagePercentageLabel
} from '../usage/usage-percentage-label'
import { UsageBar } from '../usage/usage-meter'
import { errorMessage, ReadyDetails } from './QoderCnCreditsDetails'

const POLL_INTERVAL_MS = 5 * 60 * 1000

function getAggregateQuota(
  snapshot: Extract<QoderCnUsageSnapshot, { status: 'ready' }>
): { used: number; total: number } | null {
  let remaining = 0
  let total = 0
  const addQuota = (quotaRemaining: number, quotaTotal: number): void => {
    if (!Number.isFinite(quotaRemaining) || !Number.isFinite(quotaTotal) || quotaTotal <= 0) {
      return
    }
    remaining += Math.min(quotaTotal, Math.max(0, quotaRemaining))
    total += quotaTotal
  }
  if (snapshot.planQuota) {
    addQuota(snapshot.planQuota.remaining, snapshot.planQuota.total)
  }
  if (snapshot.addOnQuota) {
    addQuota(snapshot.addOnQuota.remaining, snapshot.addOnQuota.total)
  }
  const org = snapshot.orgResourcePackage
  if (org) {
    addQuota(org.remaining, org.cap ?? org.used + org.remaining)
  }
  for (const pkg of snapshot.dedicatedResourcePackages) {
    addQuota(pkg.remaining, pkg.total)
  }
  if (total <= 0) {
    return null
  }
  return { used: Math.min(total, Math.max(0, total - remaining)), total }
}

function getAggregateUsedPercent(
  snapshot: Extract<QoderCnUsageSnapshot, { status: 'ready' }>
): number | null {
  const aggregate = getAggregateQuota(snapshot)
  return aggregate ? (aggregate.used / aggregate.total) * 100 : null
}

function ChipPercentage({
  usedPercent,
  display,
  compactBar,
  t
}: {
  usedPercent: number
  display: UsagePercentageDisplay
  compactBar: boolean
  t: Translate
}): React.JSX.Element {
  const text = formatBareUsagePercentage(usedPercent, display, t)
  if (!compactBar) {
    return <span className="tabular-nums">{text}</span>
  }
  const value = String(getDisplayedUsagePercentage(usedPercent, display))
  const at = text.indexOf(value)
  const unit = (part: string) =>
    part.trim() ? <span className="text-[0.82em] opacity-70">{part}</span> : part
  return (
    <span className="tabular-nums">
      {at === -1 ? (
        <span className="text-foreground">{text}</span>
      ) : (
        <span className="text-foreground">
          {unit(text.slice(0, at))}
          {value}
          {unit(text.slice(at + value.length))}
        </span>
      )}
    </span>
  )
}

export const QoderCnCreditsSegment = React.memo(
  function QoderCnCreditsSegment(): React.JSX.Element | null {
    const t = useTranslate()
    const display = normalizeUsagePercentageDisplay(useAppStore((s) => s.usagePercentageDisplay))
    const usageMode = normalizeStatusBarUsageMode(useAppStore((s) => s.statusBarUsageMode))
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
    const aggregateUsedPercent = ready ? getAggregateUsedPercent(ready) : null
    const compactBar = usageMode === 'compact'
    const chipClass = compactBar
      ? 'inline-flex items-center gap-[5px]'
      : 'inline-flex items-center gap-1.5'
    const chipTitle =
      snapshot.status === 'error'
        ? `QoderCN: ${errorMessage(snapshot.errorCode, t)}`
        : aggregateUsedPercent !== null
          ? `QoderCN ${formatUsagePercentageLabel(aggregateUsedPercent, display, t)}`
          : t('qoderCnCredits.ariaLabel', 'QoderCN credits')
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
                aria-label={chipTitle}
                className={cn(
                  chipClass,
                  'relative cursor-pointer rounded px-1 py-0.5 hover:bg-accent/70'
                )}
              >
                <ProviderIcon provider="qoder-cn" size={12} />
                {snapshot.status === 'error' ? (
                  <AlertTriangle size={11} className="shrink-0 text-status-warning-text" />
                ) : aggregateUsedPercent === null ? (
                  <span className="text-muted-foreground">--</span>
                ) : (
                  <>
                    {!compactBar ? (
                      <UsageBar
                        usedPercent={aggregateUsedPercent}
                        display={display}
                        className="h-[6px] w-[48px] shrink-0"
                      />
                    ) : null}
                    <ChipPercentage
                      usedPercent={aggregateUsedPercent}
                      display={display}
                      compactBar={compactBar}
                      t={t}
                    />
                  </>
                )}
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={6}>
            {chipTitle}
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
                {t('qoderCnCredits.title', 'QoderCN credits')}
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
              <ReadyDetails snapshot={ready} t={t} display={display} />
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
    )
  }
)
