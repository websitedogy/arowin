import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DailyActivitiesPage from './DailyActivitiesPage'

function jsonResponse(payload) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => payload,
  }
}

describe('DailyActivitiesPage platforms', () => {
  let container
  let root

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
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

  it('shows only Instagram, WhatsApp Status, Facebook, X, and Other in the platform selector', async () => {
    globalThis.fetch = vi.fn(() => Promise.resolve(jsonResponse({
      success: true,
      activities: [],
    })))

    root = createRoot(container)
    await act(async () => {
      root.render(<DailyActivitiesPage user={{ id: 2, role: 'telecaller' }} />)
    })

    expect(container.querySelector('#my-activity-history-title')?.textContent).toBe('My activity history')
    expect(container.textContent).not.toContain('Review your submitted platforms, screenshots, and video verification status.')

    const todayTaskBtn = container.querySelector('.daily-activity-today-button')
    await act(async () => {
      todayTaskBtn.click()
    })

    const options = Array.from(container.querySelectorAll('.daily-activity-form select option'))
      .map((opt) => ({ value: opt.value, label: opt.textContent }))

    expect(options).toEqual([
      { value: 'Instagram', label: 'Instagram' },
      { value: 'WhatsApp Status', label: 'WhatsApp Status' },
      { value: 'Facebook', label: 'Facebook' },
      { value: 'X (Twitter)', label: 'X' },
      { value: 'Other', label: 'Other' },
    ])
  })
})
