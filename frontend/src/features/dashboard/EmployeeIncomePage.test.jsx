import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import EmployeeIncomePage from './EmployeeIncomePage'

function jsonResponse(payload) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => payload,
  }
}

describe('EmployeeIncomePage', () => {
  let container
  let root

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    vi.stubGlobal('fetch', vi.fn((url) => Promise.resolve(url.includes('/attendance/history')
      ? jsonResponse({ success: true, history: { monthlySalary: 10000, days: [] } })
      : jsonResponse({ success: true, result: { incentives: [] } }))))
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

  it('removes explanatory copy and compacts the Telecaller income heading', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(<EmployeeIncomePage user={{ role: 'telecaller' }} />)
    })

    expect(container.querySelector('.employee-income-view')?.classList.contains('is-telecaller')).toBe(true)
    expect(container.querySelector('.income-role-badge')).toBeNull()
    expect(container.querySelector('.income-page-header h1')?.textContent).toBe('My Income')
    expect(container.querySelector('.income-daily-eyebrow')).toBeNull()
    expect(container.querySelector('.income-daily-heading p')).toBeNull()
    expect(container.textContent).not.toContain('means no income for that day')
    expect(container.textContent).not.toContain('Salary and attendance are in INR')
    expect(container.textContent).not.toContain('MONTHLY BREAKDOWN')
    expect(container.textContent).not.toContain('TELECALLER · INCOME')
  })
})
