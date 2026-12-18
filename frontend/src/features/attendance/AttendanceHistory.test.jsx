import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AttendanceHistory from './AttendanceHistory'

function jsonResponse(payload) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => payload,
  }
}

describe('AttendanceHistory', () => {
  let container
  let root

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({
      success: true,
      history: {
        days: [
          { date: '2026-12-01', status: 'present' },
          { date: '2026-12-25', status: 'H', holidayName: 'Christmas' },
          { date: '2026-12-27', status: 'H', isSunday: true },
          { date: '2026-12-26', status: 'leave' },
        ],
      },
    }))))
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

  it('keeps the attendance record label and clearly explains holiday and leave statuses', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(<AttendanceHistory initialMonth="2026-12" refreshToken={0} />)
    })

    expect(container.textContent).toContain('Attendance record')
    expect(container.querySelector('.attendance-history-heading h2')).toBeNull()
    const statusTabs = container.querySelectorAll('.attendance-calendar-legend [role="listitem"]')
    expect(statusTabs).toHaveLength(5)
    expect(statusTabs[1].getAttribute('aria-label')).toBe('Paid holiday')
    expect(statusTabs[4].getAttribute('aria-label')).toBe('Approved leave, unpaid')
    expect(container.querySelector('.attendance-calendar-legend-title')).toBeNull()
    expect(container.querySelector('.attendance-calendar-day.is-H')?.getAttribute('aria-label'))
      .toContain('Christmas · Paid holiday')
    expect(container.querySelector('.attendance-calendar-day-short')?.textContent).toBe('P')
    const holidayStatuses = [...container.querySelectorAll('.attendance-history-status.is-H')]
    expect(holidayStatuses.map((status) => status.textContent)).toEqual(['H', 'Sunday'])
    expect(holidayStatuses[0].getAttribute('aria-label')).toBe('Paid holiday · Christmas')
  })
})
