import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TelecallerHistoryPage from './TelecallerHistoryPage'

function jsonResponse(payload, ok = true, status = 200) {
  return {
    ok,
    status,
    headers: { get: () => null },
    json: async () => payload,
  }
}

describe('TelecallerHistoryPage', () => {
  let container
  let root

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    window.localStorage.clear()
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

  it('loads all Telecaller history categories and filters by selected category', async () => {
    window.localStorage.setItem(
      'arowin_telecaller_ppt_tracker_v2_2',
      JSON.stringify([
        {
          id: 'ppt-1',
          date: '2026-12-15',
          submission: {
            name: 'Suresh Kumar',
            mobileNumber: '9876543210',
            location: '17.24997, 80.14628',
            images: [{ id: 'img-1', name: 'a.jpg', dataUrl: '' }],
            submittedAt: '2026-12-15T10:30:00.000Z',
          },
        },
      ]),
    )

    globalThis.fetch = vi.fn((url) => {
      if (url.includes('/attendance/history')) {
        return Promise.resolve(jsonResponse({
          success: true,
          history: {
            days: [
              {
                date: '2026-12-14',
                status: 'present',
                checkInAt: '2026-12-14 09:10:00',
                checkOutAt: '2026-12-14 18:05:00',
                earned: 500,
              },
            ],
          },
        }))
      }
      if (url.includes('/sales/emergency/me')) {
        return Promise.resolve(jsonResponse({
          success: true,
          assignments: [],
          overview: {
            emergencySales: [
              {
                id: 101,
                customerReference: 'ARW-EMG-1',
                packageAmount: '350.00',
                status: 'pending',
                rejectionReason: null,
                createdAt: '2026-12-15 11:00:00',
              },
            ],
          },
        }))
      }
      if (url.includes('/sales/unlocks/me')) {
        return Promise.resolve(jsonResponse({
          success: true,
          result: {
            sales: [
              {
                id: 201,
                customerReference: 'ARW-UNL-1',
                packageAmount: '150.00',
                status: 'approved',
                rejectionReason: null,
                createdAt: '2026-12-14 15:00:00',
              },
            ],
          },
        }))
      }
      if (url.includes('/sales/incentives/me')) {
        return Promise.resolve(jsonResponse({
          success: true,
          result: {
            incentives: [
              {
                saleId: 301,
                customerReference: 'ARW-INC-1',
                packageAmount: '150.00',
                incentiveAmount: '15.00',
                approvedAt: '2026-12-14 16:00:00',
              },
            ],
          },
        }))
      }
      if (url.includes('/daily-activities')) {
        return Promise.resolve(jsonResponse({
          success: true,
          activities: [
            {
              id: 401,
              platform: 'Instagram',
              status: 'verified',
              submittedAt: '2026-12-15 09:30:00',
              decisionReason: 'Looks good',
            },
          ],
        }))
      }
      if (url.includes('/leave-requests')) {
        return Promise.resolve(jsonResponse({
          success: true,
          requests: [
            {
              id: 501,
              leaveType: 'casual_leave',
              startDate: '2026-12-12',
              endDate: '2026-12-12',
              status: 'approved',
              reason: 'Family event',
              createdAt: '2026-12-11 12:00:00',
            },
          ],
        }))
      }
      return Promise.resolve(jsonResponse({ success: true }))
    })

    root = createRoot(container)
    await act(async () => {
      root.render(<TelecallerHistoryPage user={{ id: 2, role: 'telecaller' }} />)
    })

    // All 7 history types appear by default
    expect(container.textContent).toContain('Attendance · Present')
    expect(container.textContent).toContain('ARW-EMG-1')
    expect(container.textContent).toContain('ARW-UNL-1')
    expect(container.textContent).toContain('ARW-INC-1')
    expect(container.textContent).toContain('Instagram Submission')
    expect(container.textContent).toContain('PPT Unlock · Suresh Kumar')
    expect(container.textContent).toContain('casual leave')

    // Duplicate outside pills and Refresh button are not rendered; search input stays hidden until icon clicked
    expect(container.querySelector('.telecaller-history-pills')).toBeNull()
    expect(container.querySelector('button[aria-label="Refresh history"]')).toBeNull()
    expect(container.querySelector('input[aria-label="Search history records"]')).toBeNull()

    // Filter using dropdown to Attendance
    const select = container.querySelector('select[aria-label="Filter history by type"]')
    await act(async () => {
      select.value = 'attendance'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })

    expect(container.textContent).toContain('Attendance · Present')
    expect(container.textContent).not.toContain('ARW-EMG-1')
    expect(container.textContent).not.toContain('PPT Unlock · Suresh Kumar')

    // Reset filter to All Histories, then open compact inline search box right inside header
    await act(async () => {
      select.value = 'all'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })

    const searchBtn = container.querySelector('button[aria-label="Search history"]')
    expect(searchBtn).not.toBeNull()
    await act(async () => {
      searchBtn.click()
    })

    expect(container.querySelector('.telecaller-history-search-bar')).toBeNull()
    const searchInput = container.querySelector('.telecaller-history-header input[aria-label="Search history records"]')
    expect(searchInput).not.toBeNull()

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(searchInput, 'Suresh')
      searchInput.dispatchEvent(new Event('input', { bubbles: true }))
    })

    expect(container.textContent).toContain('PPT Unlock · Suresh Kumar')
    expect(container.textContent).not.toContain('Attendance · Present')

    const closeSearchBtn = container.querySelector('button[aria-label="Close history search"]')
    expect(closeSearchBtn).not.toBeNull()
    await act(async () => {
      closeSearchBtn.click()
    })
    expect(container.querySelector('input[aria-label="Search history records"]')).toBeNull()
  })
})
