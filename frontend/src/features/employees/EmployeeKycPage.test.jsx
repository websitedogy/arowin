import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import EmployeeKycPage from './EmployeeKycPage'

function jsonResponse(payload) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => payload,
  }
}

describe('EmployeeKycPage', () => {
  let container
  let root

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({
      success: true,
      kyc: {
        status: 'not_submitted',
        profile: { fullName: 'Ramesh', mobile: '1234567890', email: 'ramesh@example.com' },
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

  it('removes top padding on Telecaller KYC without changing other roles', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(<EmployeeKycPage user={{ role: 'telecaller', name: 'Ramesh' }} />)
    })
    expect(container.querySelector('.employee-kyc-page.is-telecaller')).not.toBeNull()

    await act(async () => {
      root.render(<EmployeeKycPage user={{ role: 'team_leader', name: 'Ramesh' }} />)
    })
    expect(container.querySelector('.employee-kyc-page.is-telecaller')).toBeNull()
  })
})
