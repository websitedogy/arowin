import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MyIncentivesPage from './MyIncentivesPage'

function jsonResponse(payload) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => payload,
  }
}

describe('MyIncentivesPage', () => {
  let container
  let root

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root.unmount()
      })
      root = null
    }
    container?.remove()
    container = null
    vi.unstubAllGlobals()
  })

  it('omits the explanatory subtitle and labels incentive values for narrow layouts', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      success: true,
      result: {
        totalEarned: '25',
        incentives: [{
          saleId: 7,
          approvedAt: '2026-12-17 10:00:00',
          customerReference: 'ARW-2026-007',
          packageAmount: '250',
          incentiveAmount: '25',
        }],
      },
    })))

    root = createRoot(container)
    await act(async () => {
      root.render(<MyIncentivesPage />)
    })

    expect(container.textContent).not.toContain('Only approved sales are included in this total.')
    expect(container.querySelector('.unlock-sales-record-count')?.textContent.trim()).toBe('1 record')
    expect([...container.querySelectorAll('.unlock-sales-table tbody td')].map((cell) => cell.dataset.label))
      .toEqual(['Approved Date', 'Customer Reference', 'Package', 'Incentive Earned'])
  })
})
