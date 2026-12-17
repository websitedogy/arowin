import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SupportTicketsPage from './SupportTicketsPage'

function jsonResponse(payload) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => payload,
  }
}

describe('SupportTicketsPage', () => {
  let container
  let root

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ success: true, tickets: [] }))))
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

  it('removes Telecaller support copy and keeps a compact Support Center heading', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(<SupportTicketsPage user={{ role: 'telecaller' }} />)
    })

    expect(container.querySelector('.support-page.is-telecaller')).not.toBeNull()
    expect(container.querySelector('.support-page-heading .mini-label')).toBeNull()
    expect(container.querySelector('.support-page-heading h1')?.textContent).toBe('Support Center')
    expect(container.querySelectorAll('.support-stat-grid small')).toHaveLength(0)
    expect(container.querySelector('.support-conversation-footnote')).toBeNull()
    expect(container.textContent).not.toContain('All requests')
    expect(container.textContent).not.toContain('Open or in progress')
    expect(container.textContent).not.toContain('Needs your response')
    expect(container.textContent).not.toContain('Completed tickets')
    expect(container.textContent).not.toContain('Something not working as expected?')
    expect(container.textContent).not.toContain('Replies and updates stay attached to your ticket.')
  })
})
