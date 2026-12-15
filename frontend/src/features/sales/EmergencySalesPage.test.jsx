import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import EmergencySalesPage from './EmergencySalesPage'

function jsonResponse(payload, ok = true, status = 200) {
  return {
    ok,
    status,
    headers: { get: () => null },
    json: async () => payload,
  }
}

describe('EmergencySalesPage', () => {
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
    vi.restoreAllMocks()
  })

  it('renders Emergency Sales Target banner with expiry, 3 switch tabs defaulting to Pending, and dropdown ID verification', async () => {
    globalThis.fetch = vi.fn((url, options = {}) => {
      if (url.includes('/sales/emergency/me/customer')) {
        const body = JSON.parse(options.body || '{}')
        if (body.customerId === 'ARW100') {
          return Promise.resolve(jsonResponse({
            success: true,
            customer: {
              customerId: 'ARW100',
              customerName: 'Kiran Rao',
              packageAmount: '350.00',
              activationStatus: 'active',
              isEmployeeCredited: true,
              canSubmit: true,
              message: 'Customer details verified from Arowin Global.',
            },
          }))
        }
        return Promise.resolve(jsonResponse({
          success: false,
          message: 'Customer ID was not found in Arowin Global.',
        }, false, 404))
      }

      if (url.includes('/sales/emergency/me')) {
        return Promise.resolve(jsonResponse({
          success: true,
          assignments: [
            {
              id: 1,
              packageAmount: '1500.00',
              assignedAt: '2026-12-10 10:00:00',
              expiresAt: '2026-12-25',
              daysLeft: 10,
              status: 'active',
            },
          ],
          overview: {
            emergencyAssignment: {
              id: 1,
              packageAmount: '1500.00',
              expiresAt: '2026-12-25',
              assignedAt: '2026-12-10 10:00:00',
              status: 'active',
            },
            pendingSales: { count: 1, amount: '350.00' },
            approvedSales: { count: 1, amount: '150.00' },
            rejectedSales: { count: 0, amount: '0.00' },
            emergencySales: [
              {
                id: 10,
                customerReference: 'ARW-PEND-1',
                packageAmount: '350.00',
                status: 'pending',
                rejectionReason: null,
                createdAt: '2026-12-14 11:00:00',
              },
              {
                id: 11,
                customerReference: 'ARW-APP-1',
                packageAmount: '150.00',
                status: 'approved',
                rejectionReason: null,
                createdAt: '2026-12-13 11:00:00',
              },
            ],
            approvedEmergencySalesAmount: '150.00',
            remainingEmergencySalesAmount: '1350.00',
            unlockSalesUnlocked: false,
            canSubmitEmergencySale: true,
          },
        }))
      }

      return Promise.resolve(jsonResponse({ success: true }))
    })

    root = createRoot(container)
    await act(async () => {
      root.render(
        <EmergencySalesPage
          user={{ id: 2, name: 'Ramesh', role: 'telecaller', email: 'ramesh@arowin.com' }}
          onOverviewChange={vi.fn()}
        />,
      )
    })

    const banner = container.querySelector('.emergency-target-banner')
    expect(banner?.textContent).toContain('Emergency Sales Target')
    expect(banner?.textContent).toContain('1,500 USDT')
    expect(banner?.querySelector('.emergency-target-expiry-pill')?.textContent).toContain('2026')

    const tabs = container.querySelectorAll('.emergency-status-tabs [role="tab"]')
    expect(tabs).toHaveLength(3)
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
    expect(tabs[0].textContent).toContain('Pending')
    expect(tabs[1].textContent).toContain('Approved')
    expect(tabs[2].textContent).toContain('Rejected')

    // Pending row visible by default
    expect(container.textContent).toContain('ARW-PEND-1')
    expect(container.textContent).not.toContain('ARW-APP-1')

    // Switch to Approved tab
    await act(async () => {
      tabs[1].click()
    })
    expect(tabs[1].getAttribute('aria-selected')).toBe('true')
    expect(container.textContent).toContain('ARW-APP-1')
    expect(container.textContent).not.toContain('ARW-PEND-1')

    // Open Emergency Sales dropdown
    const dropdownTrigger = container.querySelector('.emergency-sales-done-button')
    await act(async () => {
      dropdownTrigger.click()
    })
    const menuItems = container.querySelectorAll('.emergency-sales-dropdown-menu [role="menuitem"]')
    expect(menuItems).toHaveLength(2)
    expect(menuItems[0].textContent).toBe('Business Package')
    expect(menuItems[1].textContent).toBe('Coins Buy')

    // Select Business Package to open ID verification modal
    await act(async () => {
      menuItems[0].click()
    })

    const dialog = document.body.querySelector('.unlock-token-modal[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog.textContent).toContain('Business Package')

    const idInput = dialog.querySelector('.unlock-id-check-row input')
    const checkBtn = dialog.querySelector('.unlock-check-id-button')
    const setVal = (val) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(idInput, val)
      idInput.dispatchEvent(new Event('input', { bubbles: true }))
    }

    // Check Verified ID
    await act(async () => {
      setVal('ARW100')
    })
    await act(async () => {
      checkBtn.click()
    })
    expect(dialog.querySelector('.unlock-id-verification-status.is-verified')?.textContent).toContain('Verified')

    // Check Not Verified ID
    await act(async () => {
      setVal('BAD999')
    })
    await act(async () => {
      checkBtn.click()
    })
    expect(dialog.querySelector('.unlock-id-verification-status.is-not-verified')?.textContent).toContain('Not Verified')
  })
})
