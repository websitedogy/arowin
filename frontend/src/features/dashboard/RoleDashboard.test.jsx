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
    const onNavigate = vi.fn()
    root = createRoot(container)
    await act(async () => {
      root.render(
        <RoleDashboard
          user={{ id: 2, employeeId: '609108', name: 'Ramesh', role: 'telecaller', email: 'ramesh@arowin.com' }}
          onUserUpdate={vi.fn()}
          onLogout={vi.fn()}
          currentPath="/telecaller"
          onNavigate={onNavigate}
        />,
      )
    })

    expect(container.textContent).toContain('Welcome, Ramesh')
    expect(container.querySelector('.role-dashboard-topbar')).not.toBeNull()
    expect(container.querySelector('.telecaller-home-content.is-telecaller-home')).not.toBeNull()
    expect(container.textContent).toContain('My Employee ID:')
    expect(container.textContent).toContain('609108')
    expect(container.textContent).toContain('My Incentive')
    expect(container.querySelector('.telecaller-incentive-banner')).not.toBeNull()
    expect(container.querySelector('.telecaller-workspace-rect-tab')?.textContent).toContain('Workspace')
    expect(container.querySelectorAll('.telecaller-grid-card .staff-core-card-icon')).toHaveLength(0)

    const profileTrigger = container.querySelector('button[aria-label="Profile menu for Ramesh"]')
    expect(profileTrigger).not.toBeNull()
    await act(async () => {
      profileTrigger.click()
    })
    const dropdownText = container.querySelector('.role-profile-dropdown')?.textContent || ''
    expect(dropdownText).not.toContain('Workspace')
    expect(container.textContent).not.toContain('Leads, Team Achievers, KYC, Attendance & Daily Activities')
    expect(container.textContent).not.toContain('Submit or update your profile, bank, and identity details.')
    expect(container.textContent).not.toContain('Check in from office location and view attendance history.')
    expect(container.textContent).not.toContain('View or download the latest company presentation slides.')
    expect(container.textContent).not.toContain('Upload today’s platform screenshots or Shorts and check verification.')
    expect(container.textContent).not.toContain('Colleagues celebrating approved package sales.')
    expect(container.textContent).not.toContain('Salary, attendance bonuses, and incentive breakdown.')
    expect(container.textContent).toContain('Employee KYC')
    expect(container.textContent).toContain('Attendance')
    expect(container.textContent).toContain('PPT Presentations')
    expect(container.textContent).toContain('Daily Activities')
    expect(container.textContent).toContain('Team Achievers')
    expect(container.textContent).toContain('My Income')
    expect(container.textContent).not.toContain('Customer Leads')
    expect(container.textContent).not.toContain("Today's Calling Operations Tracker")
    expect(container.textContent).not.toContain('Duty & Attendance')
    expect(container.textContent).not.toContain('My Sales Trend')
    expect(container.textContent).toContain('Live Location & Route Tracker')
    expect(container.textContent).not.toContain('Real-time map position, movement direction, and total kilometers covered today')
    expect(container.textContent).toContain('0.00 km')
    expect(container.querySelectorAll('.live-telemetry-btn')).toHaveLength(3)
    expect(container.querySelector('.live-telemetry-btn.is-coords-row')?.textContent).toContain('Coordinates')
    expect(container.textContent).not.toContain('Speed')
    expect(container.textContent).not.toContain('Pause')
    expect(container.textContent).not.toContain('Reset KM')

    const sidebarText = container.querySelector('#telecaller-sidebar')?.textContent || ''
    expect(sidebarText).toContain('Dashboard')
    expect(sidebarText).toContain('Guest List')
    expect(sidebarText).not.toContain('My Work')
    expect(sidebarText).not.toContain('Sales & Performance')
    expect(sidebarText).not.toContain('My Unlock Sales')

    const bottomNavText = container.querySelector('.workspace-bottom-nav')?.textContent || ''
    expect(bottomNavText).toContain('History')
    expect(bottomNavText).not.toContain('My Income')

    await act(async () => {
      container.querySelector('.telecaller-grid-card.tone-ppt')?.click()
    })
    expect(onNavigate).toHaveBeenCalledWith('/telecaller/ppt-presentations')

    await act(async () => {
      container.querySelector('.workspace-bottom-nav-item.is-ppt')?.click()
    })
    expect(onNavigate).toHaveBeenCalledWith('/telecaller/ppt')
  })

  it('tracks live GPS kilometers and movement direction on the Telecaller map', async () => {
    window.localStorage.clear()
    let watchSuccess = null
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        watchPosition: vi.fn((onSuccess) => {
          watchSuccess = onSuccess
          return 1
        }),
        clearWatch: vi.fn(),
      },
      configurable: true,
    })

    const onNavigate = vi.fn()
    root = createRoot(container)
    await act(async () => {
      root.render(
        <RoleDashboard
          user={{ id: 2, employeeId: '609108', name: 'Ramesh', role: 'telecaller', email: 'ramesh@arowin.com' }}
          onUserUpdate={vi.fn()}
          onLogout={vi.fn()}
          currentPath="/telecaller"
          onNavigate={onNavigate}
        />,
      )
    })

    expect(typeof watchSuccess).toBe('function')

    await act(async () => {
      watchSuccess({
        coords: { latitude: 17.385, longitude: 78.4867, accuracy: 10, heading: null, speed: 1.5 },
        timestamp: 1000,
      })
    })
    await act(async () => {
      watchSuccess({
        coords: { latitude: 17.395, longitude: 78.4867, accuracy: 10, heading: 0, speed: 4.2 },
        timestamp: 2000,
      })
    })

    expect(container.textContent).toContain('1.11 km')
    expect(container.textContent).toContain('N · 0°')
    expect(container.textContent).toContain('North')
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
    expect(container.querySelector('.telecaller-grid-card.tone-attendance')?.classList.contains('is-attendance-blinking')).toBe(true)
    await act(async () => { root.unmount() })

    await renderWithAttendance({
      serverTime: '2026-12-14T13:00:00+05:30',
      checkInFrom: '00:00:00',
      checkInUntil: '10:30:00',
      checkoutFrom: '17:30:00',
      today: { checkedInAt: '2026-12-14 09:15:00', checkedOutAt: null },
    })
    expect(container.querySelector('.telecaller-floating-action')?.textContent).toContain('Daily Activities')
    expect(container.querySelector('.telecaller-grid-card.tone-attendance')?.classList.contains('is-attendance-blinking')).toBe(false)
    await act(async () => { root.unmount() })

    await renderWithAttendance({
      serverTime: '2026-12-14T17:35:00+05:30',
      checkInFrom: '00:00:00',
      checkInUntil: '10:30:00',
      checkoutFrom: '17:30:00',
      today: { checkedInAt: '2026-12-14 09:15:00', checkedOutAt: null },
    })
    expect(container.querySelector('.telecaller-floating-action')?.textContent).toContain('Check Out')
    expect(container.querySelector('.telecaller-grid-card.tone-attendance')?.classList.contains('is-attendance-blinking')).toBe(true)
    await act(async () => { root.unmount() })

    await renderWithAttendance({
      serverTime: '2026-12-14T18:00:00+05:30',
      checkInFrom: '00:00:00',
      checkInUntil: '10:30:00',
      checkoutFrom: '17:30:00',
      today: { checkedInAt: '2026-12-14 09:15:00', checkedOutAt: '2026-12-14 17:50:00' },
    })
    expect(container.querySelector('.telecaller-floating-action')).toBeNull()
    expect(container.querySelector('.telecaller-grid-card.tone-attendance')?.classList.contains('is-attendance-blinking')).toBe(false)
  })

  it('renders the 9 Telecaller Workspace documents as clean two-column icon-free tabs', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(
        <RoleDashboard
          user={{ id: 2, employeeId: '609108', name: 'Ramesh', role: 'telecaller', email: 'ramesh@arowin.com' }}
          onUserUpdate={vi.fn()}
          onLogout={vi.fn()}
          currentPath="/telecaller/workspace"
          onNavigate={vi.fn()}
        />,
      )
    })

    const cards = container.querySelectorAll('.workspace-boxes-grid .workspace-box-card')
    expect(cards).toHaveLength(9)
    expect(container.querySelectorAll('.workspace-box-icon')).toHaveLength(0)
    expect(cards[8].classList.contains('is-full-row')).toBe(true)
    expect(cards[8].textContent).toContain('Confidentiality Agreement')
    expect(container.textContent).not.toContain('Official offer & employment record')
  })

  it('hides the corner back arrow and uses top-aligned history layout on /telecaller/history', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(
        <RoleDashboard
          user={{ id: 2, employeeId: '609108', name: 'Ramesh', role: 'telecaller', email: 'ramesh@arowin.com' }}
          onUserUpdate={vi.fn()}
          onLogout={vi.fn()}
          currentPath="/telecaller/history"
          onNavigate={vi.fn()}
        />,
      )
    })

    expect(container.querySelector('.dashboard-corner-back')).toBeNull()
    expect(container.querySelector('.role-dashboard-content.history-dashboard-content')).not.toBeNull()
    expect(container.querySelector('.telecaller-history-header h1')?.textContent).toBe('History')
  })

  it('hides the corner back arrow, Telecaller Workspace label, and Company PPT viewer on /telecaller/ppt', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(
        <RoleDashboard
          user={{ id: 2, employeeId: '609108', name: 'Ramesh', role: 'telecaller', email: 'ramesh@arowin.com' }}
          onUserUpdate={vi.fn()}
          onLogout={vi.fn()}
          currentPath="/telecaller/ppt"
          onNavigate={vi.fn()}
        />,
      )
    })

    expect(container.querySelector('.dashboard-corner-back')).toBeNull()
    expect(container.querySelector('.role-dashboard-content.ppt-dashboard-content')).not.toBeNull()
    expect(container.querySelector('.telecaller-ppt-header-row h1')?.textContent).toBe('PPT Schedule')
    expect(container.textContent).not.toContain('Telecaller Workspace')
    expect(container.textContent).not.toContain('Company PPT')
    expect(container.querySelector('.ppt-viewer-panel')).toBeNull()
  })

  it('hides the corner back arrow and uses top-aligned layout on /telecaller/emergency-sales', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(
        <RoleDashboard
          user={{ id: 2, employeeId: '609108', name: 'Ramesh', role: 'telecaller', email: 'ramesh@arowin.com' }}
          onUserUpdate={vi.fn()}
          onLogout={vi.fn()}
          currentPath="/telecaller/emergency-sales"
          onNavigate={vi.fn()}
        />,
      )
    })

    expect(container.querySelector('.dashboard-corner-back')).toBeNull()
    expect(container.querySelector('.role-dashboard-content.emergency-sales-dashboard-content')).not.toBeNull()
    expect(container.querySelector('.emergency-sales-done-button')).not.toBeNull()
  })

  it('hides the corner back arrow, uses top-aligned compact layout, and removes the table container on /telecaller/leads', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(
        <RoleDashboard
          user={{ id: 2, employeeId: '609108', name: 'Ramesh', role: 'telecaller', email: 'ramesh@arowin.com' }}
          onUserUpdate={vi.fn()}
          onLogout={vi.fn()}
          currentPath="/telecaller/leads"
          onNavigate={vi.fn()}
        />,
      )
    })

    expect(container.querySelector('.dashboard-corner-back')).toBeNull()
    expect(container.querySelector('.role-dashboard-content.guest-list-dashboard-content')).not.toBeNull()
    expect(container.querySelector('.guest-list-heading h1')?.textContent).toBe('Guest List')
    expect(container.querySelector('.guest-add-button')).not.toBeNull()
    expect(container.querySelector('.leads-table-panel')).toBeNull()
    expect(container.textContent).not.toContain('Telecaller Workspace')
  })

  it('keeps the attendance sidebar accessible without restoring the page header', async () => {
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query === '(max-width: 1024px)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))

    root = createRoot(container)
    await act(async () => {
      root.render(
        <RoleDashboard
          user={{ id: 2, employeeId: '609108', name: 'Ramesh', role: 'telecaller', email: 'ramesh@arowin.com' }}
          onUserUpdate={vi.fn()}
          onLogout={vi.fn()}
          currentPath="/telecaller/attendance"
          onNavigate={vi.fn()}
        />,
      )
    })

    expect(container.querySelector('.role-dashboard-content h1')).toBeNull()
    expect(container.querySelector('.attendance-panel-title h2')?.textContent).toBe('Attendance & Salary')
    expect(container.querySelector('.role-dashboard-topbar')).toBeNull()
    expect(container.querySelector('.telecaller-subpage-shell')).not.toBeNull()
    expect(container.querySelector('#telecaller-sidebar')).not.toBeNull()
    const menuToggle = container.querySelector('.telecaller-subpage-menu-toggle')
    expect(menuToggle?.getAttribute('aria-controls')).toBe('telecaller-sidebar')
    expect(menuToggle?.getAttribute('aria-expanded')).toBe('false')
    await act(async () => {
      menuToggle.click()
    })
    expect(menuToggle.getAttribute('aria-expanded')).toBe('true')
    expect(container.textContent).not.toContain('Telecaller Workspace')
  })
})
