import { describe, expect, it } from 'vitest'
import { parseQoderCnUsageResponse } from './qoder-cn-usage-parsing'

describe('parseQoderCnUsageResponse', () => {
  it('parses the current camelCase response with plan and organization quotas and no add-on pack', () => {
    const parsed = parseQoderCnUsageResponse(
      {
        displayMode: 'qoder',
        userType: 'teams',
        usageType: 'credits',
        isQuotaExceeded: false,
        totalUsagePercentage: 1,
        expiresAt: 1798473600000,
        refreshAt: 1798473600000,
        upgradeUrl: 'https://example.invalid/upgrade',
        isPlanQuotaProrated: false,
        userQuota: { total: 3000, used: 3000, remaining: 0, percentage: 1, unit: 'credits' },
        orgResourcePackage: {
          used: 2182,
          remaining: 3818,
          percentage: 0.36,
          unit: 'credits',
          cap: 6000,
          available: true
        }
      },
      1234
    )

    expect(parsed).toEqual({
      status: 'ready',
      updatedAt: 1234,
      userType: 'teams',
      usageType: 'credits',
      isQuotaExceeded: false,
      totalUsagePercentage: 1,
      expiresAt: 1798473600000,
      refreshAt: 1798473600000,
      upgradeUrl: 'https://example.invalid/upgrade',
      isPlanQuotaProrated: false,
      planQuota: {
        total: 3000,
        used: 3000,
        remaining: 0,
        percentage: 1,
        unit: 'credits'
      },
      addOnQuota: null,
      orgResourcePackage: {
        used: 2182,
        remaining: 3818,
        percentage: 0.36,
        unit: 'credits',
        cap: 6000,
        available: true
      },
      dedicatedResourcePackages: []
    })
  })

  it('parses snake_case payloads with add-on and dedicated packs and fills missing derived fields', () => {
    const parsed = parseQoderCnUsageResponse(
      {
        data: {
          qoderUsage: {
            user_type: 'personal',
            usage_type: 'credits',
            is_quota_exceeded: true,
            user_quota: { total: 1000, used: 250 },
            add_on_quota: { used: 50, total: 250, detail_url: 'https://example.invalid/addon' },
            dedicated_resource_packages: [
              { id: 'pkg-1', name: 'Package One', total: 80, used: 20, status: 'active' },
              null,
              { name: 'missing totals' }
            ]
          }
        }
      },
      99
    )

    expect(parsed).toMatchObject({
      status: 'ready',
      updatedAt: 99,
      userType: 'personal',
      usageType: 'credits',
      isQuotaExceeded: true,
      planQuota: {
        total: 1000,
        used: 250,
        remaining: 750,
        percentage: 0.25,
        unit: 'credits'
      },
      addOnQuota: {
        total: 250,
        used: 50,
        remaining: 200,
        percentage: 0.2,
        unit: 'credits',
        detailUrl: 'https://example.invalid/addon'
      },
      dedicatedResourcePackages: [
        {
          id: 'pkg-1',
          name: 'Package One',
          total: 80,
          used: 20,
          remaining: 60,
          percentage: 0.25,
          unit: 'credits',
          status: 'active'
        }
      ]
    })
  })

  it('returns null plan and add-on quotas when only an organization package is present', () => {
    const parsed = parseQoderCnUsageResponse(
      {
        shared_quota: { used: 10, remaining: 90, total: 100, available: false },
        dedicated_packages: [{ id: 'd1', total: 5, used: 5 }]
      },
      7
    )

    expect(parsed).toMatchObject({
      status: 'ready',
      planQuota: null,
      addOnQuota: null,
      orgResourcePackage: {
        used: 10,
        remaining: 90,
        cap: 100,
        percentage: 0.1,
        unit: 'credits',
        available: false
      },
      dedicatedResourcePackages: [
        { id: 'd1', total: 5, used: 5, remaining: 0, percentage: 1, unit: 'credits' }
      ]
    })
  })

  it('rejects payloads without usable quota data', () => {
    expect(() => parseQoderCnUsageResponse(null, 1)).toThrow('must be a JSON object')
    expect(() => parseQoderCnUsageResponse([], 1)).toThrow('must be a JSON object')
    expect(() => parseQoderCnUsageResponse({ userType: 'teams' }, 1)).toThrow(
      'contains no quota information'
    )
  })
})
