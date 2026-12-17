import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TelecallerPptTracker from './TelecallerPptTracker'

describe('TelecallerPptTracker', () => {
  let container
  let root

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    window.localStorage.clear()
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: vi.fn((onSuccess) => {
          onSuccess({
            coords: { latitude: 17.24997, longitude: 80.14628 },
          })
        }),
      },
      configurable: true,
    })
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

  it('renders Total PPTs beside Dues and 4 default date rows with Unlock buttons', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(<TelecallerPptTracker user={{ id: 7, role: 'telecaller' }} />)
    })

    const heading = container.querySelector('.telecaller-ppt-header-row h1')
    expect(heading?.textContent).toBe('PPT Schedule')
    expect(container.textContent).not.toContain('Telecaller Workspace')
    expect(container.textContent).not.toContain('Company PPT')

    const summaryTabs = container.querySelectorAll('.telecaller-ppt-summary-row .telecaller-ppt-stat-tab')
    expect(summaryTabs).toHaveLength(2)
    expect(summaryTabs[0].textContent).toContain('Total PPTs')
    expect(summaryTabs[0].textContent).toContain('0')
    expect(summaryTabs[1].textContent).toContain('Dues')
    expect(summaryTabs[1].textContent).toContain('4')

    const rows = container.querySelectorAll('.telecaller-ppt-table tbody tr')
    expect(rows).toHaveLength(4)
    expect(container.querySelectorAll('.telecaller-ppt-unlock-btn')).toHaveLength(4)
    const dates = Array.from(rows).map((row) => row.querySelector('.telecaller-ppt-date-cell strong')?.textContent)
    expect(new Set(dates).size).toBe(1)
  })

  it('opens the unlock popup, captures GPS location, enforces 5 images max, and persists submission', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(<TelecallerPptTracker user={{ id: 7, role: 'telecaller' }} />)
    })

    const firstUnlockBtn = container.querySelector('.telecaller-ppt-unlock-btn')
    await act(async () => {
      firstUnlockBtn.click()
    })

    const dialog = document.body.querySelector('.telecaller-ppt-modal[role="dialog"]')
    expect(dialog).not.toBeNull()

    const nameInput = dialog.querySelector('input[type="text"]')
    const mobileInput = dialog.querySelector('input[type="tel"]')
    const locationInput = dialog.querySelector('.telecaller-ppt-location-row input[type="text"]')
    expect(locationInput.value).toBe('17.24997, 80.14628')

    const setInputValue = (input, value) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }

    await act(async () => {
      setInputValue(nameInput, 'Suresh Kumar')
      setInputValue(mobileInput, '9876543210')
    })

    const fileInput = dialog.querySelector('input[type="file"]')
    const files = Array.from({ length: 6 }, (_, idx) => (
      new File([`img-${idx}`], `photo-${idx + 1}.png`, { type: 'image/png' })
    ))
    Object.defineProperty(fileInput, 'files', { value: files, configurable: true })

    await act(async () => {
      fileInput.dispatchEvent(new Event('change', { bubbles: true }))
      await new Promise((resolve) => setTimeout(resolve, 100))
    })

    expect(dialog.querySelectorAll('.telecaller-ppt-image-thumb')).toHaveLength(5)
    expect(dialog.textContent).toContain('5 / 5')

    const form = dialog.querySelector('.telecaller-ppt-modal-form')
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(document.body.querySelector('.telecaller-ppt-modal')).toBeNull()
    expect(container.querySelector('.telecaller-ppt-stat-tab.tone-total')?.textContent).toContain('1')
    expect(container.querySelector('.telecaller-ppt-stat-tab.tone-dues')?.textContent).toContain('3')
    expect(container.textContent).toContain('Suresh Kumar')
    expect(container.textContent).toContain('Unlocked')

    // Remount to confirm persistence when user closes and comes back
    await act(async () => {
      root.unmount()
    })
    root = createRoot(container)
    await act(async () => {
      root.render(<TelecallerPptTracker user={{ id: 7, role: 'telecaller' }} />)
    })
    expect(container.querySelector('.telecaller-ppt-stat-tab.tone-total')?.textContent).toContain('1')
    expect(container.querySelector('.telecaller-ppt-stat-tab.tone-dues')?.textContent).toContain('3')
  })

  it('automatically adds a new Date and Unlock row immediately when clicking the plus button', async () => {
    root = createRoot(container)
    await act(async () => {
      root.render(<TelecallerPptTracker user={{ id: 7, role: 'telecaller' }} />)
    })

    const addBtn = container.querySelector('.telecaller-ppt-add-btn')
    expect(addBtn).not.toBeNull()
    await act(async () => {
      addBtn.click()
    })

    expect(container.querySelector('input[type="date"]')).toBeNull()
    expect(container.querySelectorAll('.telecaller-ppt-table tbody tr')).toHaveLength(5)
    expect(container.querySelector('.telecaller-ppt-stat-tab.tone-dues')?.textContent).toContain('5')
  })
})
