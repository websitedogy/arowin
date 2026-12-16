import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import TelecallerPptPresentationsPage from './TelecallerPptPresentationsPage'
import { getPptStorageKey } from './pptStorage'

describe('TelecallerPptPresentationsPage', () => {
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
  })

  it('lists Name + View and opens uploaded details in table format when clicking View', async () => {
    window.localStorage.setItem(
      getPptStorageKey(7),
      JSON.stringify([
        {
          id: 'ppt-2026-12-16-1',
          date: '2026-12-16',
          submission: {
            name: 'Suresh Kumar',
            mobileNumber: '9876543210',
            location: '17.24997, 80.14628',
            images: [
              { id: 'img-1', name: 'slide-1.png', dataUrl: 'data:image/png;base64,AA==' },
              { id: 'img-2', name: 'slide-2.png', dataUrl: 'data:image/png;base64,BB==' },
            ],
            submittedAt: '2026-12-16T10:15:00.000Z',
          },
        },
        {
          id: 'ppt-2026-12-16-2',
          date: '2026-12-16',
          submission: null,
        },
      ]),
    )

    root = createRoot(container)
    await act(async () => {
      root.render(<TelecallerPptPresentationsPage user={{ id: 7, role: 'telecaller' }} />)
    })

    // Initial view shows Name and View button (only submitted records, not blank dues)
    const listTable = container.querySelector('.ppt-presentations-list-table')
    expect(listTable).not.toBeNull()
    expect(listTable.textContent).toContain('Suresh Kumar')
    expect(container.querySelectorAll('.ppt-presentation-view-btn')).toHaveLength(1)
    expect(container.querySelector('.ppt-presentation-detail-table')).toBeNull()

    // Click View -> opens clear table with Name, Mobile Number, Location, Submitted, Images
    await act(async () => {
      container.querySelector('.ppt-presentation-view-btn').click()
    })

    const detailTable = container.querySelector('.ppt-presentation-detail-table')
    expect(detailTable).not.toBeNull()
    expect(detailTable.textContent).toContain('Suresh Kumar')
    expect(detailTable.textContent).toContain('9876543210')
    expect(detailTable.textContent).toContain('17.24997, 80.14628')
    expect(detailTable.querySelector('a.ppt-detail-map-link')?.getAttribute('href')).toContain('17.24997%2C80.14628')
    expect(detailTable.textContent).toContain('Images (2)')
    expect(detailTable.querySelectorAll('.ppt-detail-image-card img')).toHaveLength(2)

    // Back button returns to Name + View list
    await act(async () => {
      container.querySelector('.ppt-presentation-back-btn').click()
    })
    expect(container.querySelector('.ppt-presentations-list-table')).not.toBeNull()
    expect(container.querySelector('.ppt-presentation-detail-table')).toBeNull()
  })
})
