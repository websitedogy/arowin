import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LeadsEntryPage from './LeadsEntryPage'

function jsonResponse(payload) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => payload,
  }
}

describe('LeadsEntryPage (Guest List)', () => {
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

  it('renders 4 Guest List switch tabs in one row and shows a Call button for interested candidates', async () => {
    window.localStorage.setItem(
      'arowin_telecaller_guest_statuses_v1_2',
      JSON.stringify({ 1: 'interested', 2: 'not_interested', 3: 'purchased' }),
    )

    globalThis.fetch = vi.fn((url) => {
      if (url.includes('/leads')) {
        return Promise.resolve(jsonResponse({
          success: true,
          leads: [
            {
              id: 1,
              leadId: 'LD-000001',
              customerName: 'Ananya Sharma',
              mobileNumber: '9876543210',
              stateName: 'Telangana',
              district: 'Hyderabad',
              email: 'ananya@example.com',
              age: 26,
              gender: 'female',
              note: 'Interested in demo',
              createdAt: '2026-12-15 10:00:00',
            },
            {
              id: 2,
              leadId: 'LD-000002',
              customerName: 'Rahul Verma',
              mobileNumber: '9123456789',
              stateName: 'Andhra Pradesh',
              district: 'Khammam',
              email: 'rahul@example.com',
              age: 30,
              gender: 'male',
              note: 'Later',
              createdAt: '2026-12-15 09:00:00',
            },
            {
              id: 3,
              leadId: 'LD-000003',
              customerName: 'Meera Nair',
              mobileNumber: '9988776655',
              stateName: 'Kerala',
              district: 'Kochi',
              email: 'meera@example.com',
              age: 28,
              gender: 'female',
              note: 'Bought package',
              createdAt: '2026-12-15 08:00:00',
            },
          ],
        }))
      }
      if (url.includes('/territories')) {
        return Promise.resolve(jsonResponse({ success: true, states: [] }))
      }
      return Promise.resolve(jsonResponse({ success: true }))
    })

    root = createRoot(container)
    await act(async () => {
      root.render(<LeadsEntryPage user={{ id: 2, role: 'telecaller' }} />)
    })

    expect(container.querySelector('h1')?.textContent).toBe('Guest List')
    expect(container.querySelector('.leads-table-panel')).toBeNull()
    expect(container.querySelector('.guest-list-table-wrap .guest-list-table')).not.toBeNull()
    expect(container.querySelector('.guest-add-button')).not.toBeNull()

    const tabs = container.querySelectorAll('.guest-list-tabs [role="tab"]')
    expect(tabs).toHaveLength(4)
    expect(tabs[0].textContent).toContain('List')
    expect(tabs[1].textContent).toContain('Interest Persons')
    expect(tabs[2].textContent).toContain('Not Interested Persons')
    expect(tabs[3].textContent).toContain('Purchased')

    // Switch to Interest Persons tab
    await act(async () => {
      tabs[1].click()
    })
    expect(container.textContent).toContain('Ananya Sharma')
    expect(container.textContent).not.toContain('Rahul Verma')
    const callLink = container.querySelector('.guest-call-button')
    expect(callLink).not.toBeNull()
    expect(callLink.getAttribute('href')).toBe('tel:9876543210')

    // Switch to Not Interested Persons tab
    await act(async () => {
      tabs[2].click()
    })
    expect(container.textContent).toContain('Rahul Verma')
    expect(container.querySelector('.guest-call-button')).toBeNull()

    // Switch to Purchased tab
    await act(async () => {
      tabs[3].click()
    })
    expect(container.textContent).toContain('Meera Nair')
  })
})
