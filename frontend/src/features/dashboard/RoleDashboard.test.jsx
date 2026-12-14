import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RoleDashboard from './RoleDashboard.jsx'

function jsonResponse(payload) {
  return {
    ok: true,
    headers: { get: () => null },
    json: async () => payload,
  }
}

describe('RoleDashboard (telecaller)', () => {
  let container
  let root

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    vi.stubGlobal('fetch', vi.fn((url) => {
      if (url.includes('/sales/emergency/me')) {
        return Promise.resolve(jsonResponse({
          success: true,
          overview: { unlockSalesUnlocked: false, emergencyAssignment: null },
        }))
      }
      if (url.includes('/sales/performance')) {
        return Promise.resolve(jsonResponse({
          success: true,
          performance: { month: '2026-12', scope: 'self', monthlyTarget: null, dailySales: [] },
        }))
      }
      if (url.includes('/sales/incentives/me')) {
        return Promise.resolve(jsonResponse({
          success: true,
          result: { totalEarned: '0.00', incentives: [] },
        }))
      }
      if (url.includes('/leads')) {
        return Promise.resolve(jsonResponse({ success: true, leads: [] }))
      }
      if (url.includes('/attendance/me')) {
        return Promise.resolve(jsonResponse({ success: true, attendance: null }))
      }
      if (url.includes('/sales/team-achievements')) {
        return Promise.resolve(jsonResponse({ success: true, result: { achievements: [] } }))
      }
      if (url.includes('/employee-kyc')) {
        return Promise.resolve(jsonResponse({ success: true, kyc: { status: 'not_submitted' } }))
      }
      if (url.includes('/daily-activities')) {
        return Promise.resolve(jsonResponse({ success: true, activities: [] }))
      }
      return Promise.resolve(jsonResponse({ success: true }))
    }))
  })

  afterEach(async () => {
    await act(async () => {
      root?.unmount()
    })
    container?.remove()
    vi.unstubAllGlobals()
  })

  it('renders the telecaller home dashboard without crashing', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(
        <RoleDashboard
          user={{ id: 2, employeeId: '609108', name: 'Ramesh', role: 'telecaller', email: 'ramesh@arowin.com' }}
          onUserUpdate={vi.fn()}
          onLogout={vi.fn()}
          currentPath="/telecaller"
          onNavigate={vi.fn()}
        />,
      )
    })

    expect(container.textContent).toContain('Welcome, Ramesh')
    expect(container.textContent).toContain('Customer Leads')
    expect(container.textContent).toContain('Team Achievers')
    expect(container.textContent).toContain('Employee KYC')
    expect(container.textContent).toContain('Attendance')
    expect(container.textContent).toContain('Daily Activities')
    expect(container.textContent).not.toContain("Today's Calling Operations Tracker")
    expect(container.textContent).not.toContain('Duty & Attendance')
  })

  it('shows Attendance during morning check-in, Daily Activities after check-in, and hides after check-out', async () => {
    const mockFetchWithAttendance = (attendance) => vi.fn((url) => {
      if (url.includes('/attendance/me')) {
        return Promise.resolve(jsonResponse({ success: true, attendance }))
      }
      if (url.includes('/sales/emergency/me')) {
        return Promise.resolve(jsonResponse({ success: true, overview: { unlockSalesUnlocked: false } }))
      }
      if (url.includes('/sales/performance')) {
        return Promise.resolve(jsonResponse({
          success: true,
          performance: { month: '2026-12', scope: 'self', monthlyTarget: null, dailySales: [] },
        }))
      }
      if (url.includes('/sales/incentives/me')) {
        return Promise.resolve(jsonResponse({ success: true, result: { totalEarned: '0.00', incentives: [] } }))
      }
      if (url.includes('/leads')) {
        return Promise.resolve(jsonResponse({ success: true, leads: [] }))
      }
      if (url.includes('/sales/team-achievements')) {
        return Promise.resolve(jsonResponse({ success: true, result: { achievements: [] } }))
      }
      if (url.includes('/employee-kyc')) {
        return Promise.resolve(jsonResponse({ success: true, kyc: { status: 'not_submitted' } }))
      }
      if (url.includes('/daily-activities')) {
        return Promise.resolve(jsonResponse({ success: true, activities: [] }))
      }
      return Promise.resolve(jsonResponse({ success: true }))
    })

    const renderWithAttendance = async (attendance) => {
      vi.stubGlobal('fetch', mockFetchWithAttendance(attendance))
      root = createRoot(container)
      await act(async () => {
        root.render(
          <RoleDashboard
            user={{ id: 2, employeeId: '609108', name: 'Ramesh', role: 'telecaller', email: 'ramesh@arowin.com' }}
            onUserUpdate={vi.fn()}
            onLogout={vi.fn()}
            currentPath="/telecaller"
            onNavigate={vi.fn()}
          />,
        )
      })
    }

    await renderWithAttendance({
      serverTime: '2026-12-14T09:15:00+05:30',
      checkInFrom: '00:00:00',
      checkInUntil: '10:30:00',
      checkoutFrom: '17:30:00',
      today: null,
    })
    expect(container.querySelector('.telecaller-floating-action')?.textContent).toContain('Check In')
    await act(async () => { root.unmount() })

    await renderWithAttendance({
      serverTime: '2026-12-14T13:00:00+05:30',
      checkInFrom: '00:00:00',
      checkInUntil: '10:30:00',
      checkoutFrom: '17:30:00',
      today: { checkedInAt: '2026-12-14 09:15:00', checkedOutAt: null },
    })
    expect(container.querySelector('.telecaller-floating-action')?.textContent).toContain('Daily Activities')
    await act(async () => { root.unmount() })

    await renderWithAttendance({
      serverTime: '2026-12-14T17:35:00+05:30',
      checkInFrom: '00:00:00',
      checkInUntil: '10:30:00',
      checkoutFrom: '17:30:00',
      today: { checkedInAt: '2026-12-14 09:15:00', checkedOutAt: null },
    })
    expect(container.querySelector('.telecaller-floating-action')?.textContent).toContain('Check Out')
    await act(async () => { root.unmount() })

    await renderWithAttendance({
      serverTime: '2026-12-14T18:00:00+05:30',
      checkInFrom: '00:00:00',
      checkInUntil: '10:30:00',
      checkoutFrom: '17:30:00',
      today: { checkedInAt: '2026-12-14 09:15:00', checkedOutAt: '2026-12-14 17:50:00' },
    })
    expect(container.querySelector('.telecaller-floating-action')).toBeNull()
  })
})
