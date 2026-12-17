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
          assignments: [
            {
              id: 102,
              packageAmount: '5000.00',
              expiresAt: '2026-12-30',
              note: null,
              status: 'active',
              assignedAt: '2026-12-15 10:00:00',
            },
          ],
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

    // Renders table format without outer container wrapper or Telecaller Workspace text
    expect(container.querySelector('.telecaller-history-container')).toBeNull()
    expect(container.textContent).not.toContain('Telecaller Workspace')
    const controlsRow = container.querySelector('.telecaller-history-controls')
    expect(controlsRow).not.toBeNull()
    expect(controlsRow.querySelector('.telecaller-history-count-pill')?.textContent).toContain('8 records')
    const table = container.querySelector('table.telecaller-history-table')
    expect(table).not.toBeNull()
    expect(Array.from(table.querySelectorAll('thead th')).map((th) => th.textContent)).toEqual([
      'Date',
      'Category',
      'Record',
      'Details',
      'Status',
    ])
    expect(table.querySelectorAll('tbody tr')).toHaveLength(8)
    const assignedTargetRow = Array.from(table.querySelectorAll('tbody tr'))
      .find((row) => row.textContent.includes('Target · 5,000 USDT'))
    expect(assignedTargetRow).toBeDefined()
    expect(assignedTargetRow.querySelector('.telecaller-history-detail-cell span')?.textContent)
      .toBe('Expires Dec 30, 2026')

    // Duplicate outside pills, Refresh button, search controls, and redundant filter labels are not rendered
    expect(container.querySelector('.telecaller-history-pills')).toBeNull()
    expect(container.querySelector('button[aria-label="Refresh history"]')).toBeNull()
    expect(container.querySelector('button[aria-label="Search history"]')).toBeNull()
    expect(container.querySelector('input[aria-label="Search history records"]')).toBeNull()
    expect(container.textContent).not.toContain('Filter History')
    expect(container.textContent).not.toContain('Attendance Month')

    // Filter using dropdown to Attendance
    const select = container.querySelector('select[aria-label="Filter history by type"]')
    await act(async () => {
      select.value = 'attendance'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })

    expect(container.querySelectorAll('table.telecaller-history-table tbody tr')).toHaveLength(1)
    expect(container.textContent).toContain('Attendance · Present')
    expect(container.textContent).not.toContain('ARW-EMG-1')
    expect(container.textContent).not.toContain('PPT Unlock · Suresh Kumar')
  })

  it('paginates history rows, supports page size changes, and resets to page 1 on filter changes', async () => {
    const activities = Array.from({ length: 15 }, (_, index) => {
      const num = index + 1
      const day = String(16 - Math.floor(index / 2)).padStart(2, '0')
      const hour = String(20 - (index % 10)).padStart(2, '0')
      return {
        id: 700 + num,
        platform: `Platform-${String(num).padStart(2, '0')}`,
        status: num % 2 === 0 ? 'verified' : 'pending',
        submittedAt: `2026-12-${day} ${hour}:00:00`,
        decisionReason: `Note ${num}`,
      }
    })

    globalThis.fetch = vi.fn((url) => {
      if (url.includes('/daily-activities')) {
        return Promise.resolve(jsonResponse({ success: true, activities }))
      }
      if (url.includes('/attendance/history')) {
        return Promise.resolve(jsonResponse({ success: true, history: { days: [] } }))
      }
      if (url.includes('/sales/emergency/me')) {
        return Promise.resolve(jsonResponse({ success: true, assignments: [], overview: { emergencySales: [] } }))
      }
      if (url.includes('/sales/unlocks/me')) {
        return Promise.resolve(jsonResponse({ success: true, result: { sales: [] } }))
      }
      if (url.includes('/sales/incentives/me')) {
        return Promise.resolve(jsonResponse({ success: true, result: { incentives: [] } }))
      }
      if (url.includes('/leave-requests')) {
        return Promise.resolve(jsonResponse({ success: true, requests: [] }))
      }
      return Promise.resolve(jsonResponse({ success: true }))
    })

    root = createRoot(container)
    await act(async () => {
      root.render(<TelecallerHistoryPage user={{ id: 2, role: 'telecaller' }} />)
    })

    const pagination = container.querySelector('nav.telecaller-history-pagination')
    expect(pagination).not.toBeNull()
    expect(pagination.textContent).toContain('Showing 1–10 of 15')
    expect(container.querySelectorAll('table.telecaller-history-table tbody tr')).toHaveLength(10)

    const prevBtn = pagination.querySelector('button[aria-label="Previous page"]')
    const nextBtn = pagination.querySelector('button[aria-label="Next page"]')
    expect(prevBtn.disabled).toBe(true)
    expect(nextBtn.disabled).toBe(false)

    await act(async () => {
      nextBtn.click()
    })

    expect(container.querySelector('nav.telecaller-history-pagination').textContent).toContain('Showing 11–15 of 15')
    expect(container.querySelectorAll('table.telecaller-history-table tbody tr')).toHaveLength(5)
    expect(container.querySelector('button[aria-label="Page 2"]').getAttribute('aria-current')).toBe('page')
    expect(container.querySelector('button[aria-label="Next page"]').disabled).toBe(true)

    // Changing filter resets back to page 1
    const select = container.querySelector('select[aria-label="Filter history by type"]')
    await act(async () => {
      select.value = 'daily_activities'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(container.querySelector('button[aria-label="Page 1"]').getAttribute('aria-current')).toBe('page')
    expect(container.querySelector('nav.telecaller-history-pagination').textContent).toContain('Showing 1–10 of 15')

    // Pagination rows dropdown has 10, 20, All options; changing to 20 displays all 15 rows on page 1
    const pageSizeSelect = container.querySelector('select[aria-label="Rows per page"]')
    expect(Array.from(pageSizeSelect.querySelectorAll('option')).map((opt) => opt.textContent)).toEqual([
      '10',
      '20',
      'All',
    ])
    await act(async () => {
      pageSizeSelect.value = '20'
      pageSizeSelect.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(container.querySelectorAll('table.telecaller-history-table tbody tr')).toHaveLength(15)
    expect(container.querySelector('nav.telecaller-history-pagination').textContent).toContain('Showing 1–15 of 15')

    // Changing to All also displays all 15 rows on page 1
    await act(async () => {
      pageSizeSelect.value = 'all'
      pageSizeSelect.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(container.querySelectorAll('table.telecaller-history-table tbody tr')).toHaveLength(15)
    expect(container.querySelector('nav.telecaller-history-pagination').textContent).toContain('Showing 1–15 of 15')
  })
})
