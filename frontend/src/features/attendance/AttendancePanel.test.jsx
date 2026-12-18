import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AttendancePanel from './AttendancePanel'

function jsonResponse(payload) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => payload,
  }
}

describe('AttendancePanel', () => {
  let container
  let root
  let attendanceOverrides

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    attendanceOverrides = {}
    vi.stubGlobal('fetch', vi.fn((url) => {
      if (url.includes('/attendance/me')) {
        return Promise.resolve(jsonResponse({
          success: true,
          attendance: {
            salaryConfigured: true,
            officeConfigured: true,
            monthlySalary: 30000,
            dailySalary: 1000,
            earned: 1000,
            leaveDeductions: 0,
            lateDeductions: 0,
            month: '2026-12',
            today: null,
            todayIsHoliday: false,
            todayIsSunday: false,
            todayIsApprovedLeave: false,
            officeRadiusMeters: 200,
            checkInFrom: '00:00:00',
            checkInUntil: '10:30:00',
            checkoutFrom: '17:30:00',
            serverTime: '2026-12-17T09:00:00+05:30',
            ...attendanceOverrides,
          },
        }))
      }
      if (url.includes('/attendance/history')) {
        return Promise.resolve(jsonResponse({
          success: true,
          history: { days: [] },
        }))
      }
      return Promise.resolve(jsonResponse({ success: true }))
    }))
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

  it('omits the attendance instruction card and removed pay sentence', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(<AttendancePanel />)
    })

    expect(container.querySelector('.attendance-action-guide')).toBeNull()
    expect(container.textContent).not.toContain('Allow location access, take a selfie, then submit.')
    expect(container.textContent).not.toContain('Your verified office location, selfie, and official date and time are saved with attendance.')
    expect(container.textContent).toContain('Deductions')
    expect(container.textContent).not.toContain('Cut-offs')
    expect(container.textContent).not.toContain('earned after a completed check-in and check-out')
    expect(container.textContent).not.toContain('approved leave is unpaid')
  })

  it('uses short professional labels for the salary summary', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(<AttendancePanel />)
    })

    expect([...container.querySelectorAll('.attendance-salary-scales span')].map((label) => label.textContent))
      .toEqual(['Salary', 'Earned', 'Deductions'])
  })

  it('shows Sunday as the paid-holiday status on Sundays', async () => {
    attendanceOverrides = { todayIsHoliday: true, todayIsSunday: true }
    root = createRoot(container)
    await act(async () => {
      root.render(<AttendancePanel />)
    })

    expect(container.querySelector('.attendance-today-status span')?.textContent).toBe('Today: Sunday')
  })

  it('shows H for non-Sunday paid holidays', async () => {
    attendanceOverrides = { todayIsHoliday: true, todayHolidayName: 'Christmas' }
    root = createRoot(container)
    await act(async () => {
      root.render(<AttendancePanel />)
    })

    expect(container.querySelector('.attendance-today-status span')?.textContent).toBe('Today: H')
    expect(container.querySelector('.attendance-today-status span')?.getAttribute('title')).toBe('Christmas')
  })
})
