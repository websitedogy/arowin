import { useEffect, useMemo, useState } from 'react'
import { apiRequest } from '../../api'
import formatDateTime from '../../utils/formatDateTime'
import { formatCurrency, formatUsdt } from '../../utils/formatters'

const HISTORY_CATEGORIES = [
  { key: 'all', label: 'All Histories' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'emergency_sales', label: 'Emergency Sales' },
  { key: 'unlock_sales', label: 'Unlock Sales' },
  { key: 'incentives', label: 'Incentives' },
  { key: 'daily_activities', label: 'Daily Activities' },
  { key: 'ppt', label: 'PPT' },
  { key: 'leave', label: 'Leave' },
]

function getCurrentIstMonth() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date())
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${map.year}-${map.month}`
}

function getTodayIstDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${map.year}-${map.month}-${map.day}`
}

function buildMonthOptions() {
  const base = new Date()
  base.setDate(1)
  return Array.from({ length: 12 }, (_, offset) => {
    const d = new Date(base)
    d.setMonth(d.getMonth() - offset)
    return {
      value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(d),
    }
  })
}

function displayDate(value) {
  if (!value) return '—'
  return formatDateTime(value, undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }, { assumedOffset: '+05:30' })
}

function displayTime(value) {
  if (!value) return '—'
  return formatDateTime(value, 'en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }, { fallback: '—', assumedOffset: '+05:30' })
}

function toTimestamp(value) {
  if (!value) return 0
  const normalized = String(value).includes('T') ? String(value) : `${String(value).replace(' ', 'T')}+05:30`
  const ms = Date.parse(normalized)
  return Number.isNaN(ms) ? 0 : ms
}

function loadPptHistory(userId) {
  try {
    const raw = window.localStorage.getItem(`arowin_telecaller_ppt_tracker_v2_${userId || 'guest'}`)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((entry) => Boolean(entry?.submission))
      .map((entry) => {
        const sub = entry.submission
        const photoCount = Array.isArray(sub.images) ? sub.images.length : 0
        const dateValue = sub.submittedAt || entry.date
        return {
          id: `ppt-${entry.id}`,
          category: 'ppt',
          categoryLabel: 'PPT',
          title: `PPT Unlock · ${sub.name || 'Customer'}`,
          detail: [
            sub.mobileNumber,
            sub.location,
            photoCount ? `${photoCount} ${photoCount === 1 ? 'image' : 'images'}` : null,
          ].filter(Boolean).join(' · '),
          status: 'unlocked',
          statusTone: 'approved',
          dateLabel: displayDate(dateValue),
          sortTime: toTimestamp(dateValue),
        }
      })
  } catch {
    return []
  }
}

const PAGE_SIZE_OPTIONS = [10, 25, 50]

function buildPaginationItems(currentPage, totalPages) {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1)
  }

  const items = [1]
  const start = Math.max(2, currentPage - 1)
  const end = Math.min(totalPages - 1, currentPage + 1)

  if (start > 3) {
    items.push('ellipsis-left')
  } else if (start === 3) {
    items.push(2)
  }

  for (let page = start; page <= end; page += 1) {
    items.push(page)
  }

  if (end < totalPages - 2) {
    items.push('ellipsis-right')
  } else if (end === totalPages - 2) {
    items.push(totalPages - 1)
  }

  items.push(totalPages)
  return items
}

export default function TelecallerHistoryPage({ user }) {
  const monthOptions = useMemo(() => buildMonthOptions(), [])
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentIstMonth())
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [historyState, setHistoryState] = useState({
    loadedKey: '',
    items: [],
  })

  const currentKey = `${user?.id || 'guest'}::${selectedMonth}`
  const isLoading = historyState.loadedKey !== currentKey

  useEffect(() => {
    let active = true
    const monthParam = encodeURIComponent(selectedMonth)
    const todayIso = getTodayIstDate()

    Promise.allSettled([
      apiRequest(`/attendance/history?month=${monthParam}`),
      apiRequest('/sales/emergency/me'),
      apiRequest('/sales/unlocks/me'),
      apiRequest('/sales/incentives/me'),
      apiRequest('/daily-activities'),
      apiRequest('/leave-requests'),
    ]).then(([attRes, emgRes, unlockRes, incRes, actRes, leaveRes]) => {
      if (!active) return

      const collected = []

      if (attRes.status === 'fulfilled' && Array.isArray(attRes.value?.history?.days)) {
        const statusText = {
          present: 'Present',
          absent: 'Absent',
          incomplete: 'Incomplete',
          leave: 'Leave',
          H: 'Holiday',
        }
        attRes.value.history.days.forEach((day) => {
          if (!day?.date || day.date > todayIso) return
          if (!day.checkInAt && !day.checkOutAt && !['present', 'absent', 'incomplete', 'leave', 'H'].includes(day.status)) {
            return
          }
          const label = day.status === 'H' ? `Holiday${day.holidayName ? ` · ${day.holidayName}` : ''}` : (statusText[day.status] || day.status)
          collected.push({
            id: `att-${day.date}`,
            category: 'attendance',
            categoryLabel: 'Attendance',
            title: `Attendance · ${label}`,
            detail: [
              day.checkInAt ? `In ${displayTime(day.checkInAt)}` : null,
              day.checkOutAt ? `Out ${displayTime(day.checkOutAt)}` : null,
              Number(day.earned) > 0 ? `Earned ${formatCurrency(day.earned)}` : null,
            ].filter(Boolean).join(' · ') || 'No punch recorded',
            status: label,
            statusTone: day.status === 'present' || day.status === 'H'
              ? 'approved'
              : day.status === 'incomplete' || day.status === 'leave'
                ? 'pending'
                : 'rejected',
            dateLabel: displayDate(day.date),
            sortTime: toTimestamp(day.checkInAt || day.date),
          })
        })
      }

      if (emgRes.status === 'fulfilled') {
        const emgSales = emgRes.value?.overview?.emergencySales
        if (Array.isArray(emgSales)) {
          emgSales.forEach((sale) => {
            collected.push({
              id: `emg-sale-${sale.id}`,
              category: 'emergency_sales',
              categoryLabel: 'Emergency Sales',
              title: `Customer ${sale.customerReference} · ${formatUsdt(sale.packageAmount)}`,
              detail: sale.rejectionReason || (sale.status === 'pending' ? 'Awaiting Sub Editor review' : 'Emergency sale entry'),
              status: sale.status,
              statusTone: sale.status,
              dateLabel: displayDate(sale.createdAt),
              sortTime: toTimestamp(sale.createdAt),
            })
          })
        }
        const assignments = emgRes.value?.assignments
        if (Array.isArray(assignments)) {
          assignments.forEach((item) => {
            collected.push({
              id: `emg-assign-${item.id}`,
              category: 'emergency_sales',
              categoryLabel: 'Emergency Sales',
              title: `Target Assigned · ${formatUsdt(item.packageAmount)}`,
              detail: `Expiry: ${displayDate(item.expiresAt)}${item.note ? ` · ${item.note}` : ''}`,
              status: item.status || 'active',
              statusTone: item.status === 'expired' ? 'rejected' : 'approved',
              dateLabel: displayDate(item.assignedAt),
              sortTime: toTimestamp(item.assignedAt),
            })
          })
        }
      }

      if (unlockRes.status === 'fulfilled' && Array.isArray(unlockRes.value?.result?.sales)) {
        unlockRes.value.result.sales.forEach((sale) => {
          collected.push({
            id: `unlock-${sale.id}`,
            category: 'unlock_sales',
            categoryLabel: 'Unlock Sales',
            title: `Customer ${sale.customerReference} · ${formatUsdt(sale.packageAmount)}`,
            detail: sale.rejectionReason || (sale.status === 'pending' ? 'Awaiting Sub Editor review' : 'Unlock sale submission'),
            status: sale.status,
            statusTone: sale.status,
            dateLabel: displayDate(sale.createdAt),
            sortTime: toTimestamp(sale.createdAt),
          })
        })
      }

      if (incRes.status === 'fulfilled' && Array.isArray(incRes.value?.result?.incentives)) {
        incRes.value.result.incentives.forEach((item) => {
          collected.push({
            id: `inc-${item.saleId}`,
            category: 'incentives',
            categoryLabel: 'Incentives',
            title: `Incentive ${formatUsdt(item.incentiveAmount)} · ${item.customerReference}`,
            detail: `Package ${formatUsdt(item.packageAmount)}`,
            status: 'earned',
            statusTone: 'approved',
            dateLabel: displayDate(item.approvedAt),
            sortTime: toTimestamp(item.approvedAt),
          })
        })
      }

      if (actRes.status === 'fulfilled' && Array.isArray(actRes.value?.activities)) {
        actRes.value.activities.forEach((activity) => {
          collected.push({
            id: `act-${activity.id}`,
            category: 'daily_activities',
            categoryLabel: 'Daily Activities',
            title: `${activity.platform || 'Activity'} Submission`,
            detail: activity.decisionReason || (activity.status === 'pending' ? 'Awaiting verification' : 'Activity verified'),
            status: activity.status,
            statusTone: activity.status === 'verified' ? 'approved' : activity.status,
            dateLabel: displayDate(activity.submittedAt),
            sortTime: toTimestamp(activity.submittedAt),
          })
        })
      }

      if (leaveRes.status === 'fulfilled' && Array.isArray(leaveRes.value?.requests)) {
        leaveRes.value.requests.forEach((req) => {
          const range = req.startDate && req.endDate && req.startDate !== req.endDate
            ? `${displayDate(req.startDate)} – ${displayDate(req.endDate)}`
            : displayDate(req.startDate || req.createdAt)
          collected.push({
            id: `leave-${req.id}`,
            category: 'leave',
            categoryLabel: 'Leave',
            title: `${String(req.leaveType || 'Leave').replace(/_/g, ' ')} · ${range}`,
            detail: req.reason || 'Leave request',
            status: req.status,
            statusTone: req.status,
            dateLabel: displayDate(req.createdAt || req.startDate),
            sortTime: toTimestamp(req.createdAt || req.startDate),
          })
        })
      }

      collected.push(...loadPptHistory(user?.id))
      collected.sort((a, b) => b.sortTime - a.sortTime)

      setHistoryState({
        loadedKey: currentKey,
        items: collected,
      })
    })

    return () => {
      active = false
    }
  }, [currentKey, selectedMonth, user?.id])

  const categoryCounts = useMemo(() => {
    const counts = { all: historyState.items.length }
    HISTORY_CATEGORIES.forEach((cat) => {
      if (cat.key !== 'all') counts[cat.key] = 0
    })
    historyState.items.forEach((item) => {
      counts[item.category] = (counts[item.category] || 0) + 1
    })
    return counts
  }, [historyState.items])

  const filteredItems = useMemo(() => {
    if (selectedCategory === 'all') return historyState.items
    return historyState.items.filter((item) => item.category === selectedCategory)
  }, [historyState.items, selectedCategory])

  const totalItems = filteredItems.length
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const firstItem = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1
  const lastItem = Math.min(safePage * pageSize, totalItems)
  const paginatedItems = useMemo(() => {
    const startIndex = (safePage - 1) * pageSize
    return filteredItems.slice(startIndex, startIndex + pageSize)
  }, [filteredItems, pageSize, safePage])
  const paginationItems = useMemo(
    () => buildPaginationItems(safePage, totalPages),
    [safePage, totalPages],
  )
  const selectedCategoryLabel = HISTORY_CATEGORIES.find((c) => c.key === selectedCategory)?.label || 'History'

  return (
    <section className="telecaller-history-page" aria-label="Telecaller history">
      <header className="telecaller-history-header">
        <div className="telecaller-history-title-copy">
          <span className="mini-label">Telecaller Workspace</span>
          <h1>History</h1>
        </div>
      </header>

      <div className="telecaller-history-container">
        <div className="telecaller-history-toolbar">
          <div className="telecaller-history-controls">
            <label className="telecaller-history-filter-field">
              <span>Filter History</span>
              <select
                value={selectedCategory}
                onChange={(event) => {
                  setSelectedCategory(event.target.value)
                  setCurrentPage(1)
                }}
                aria-label="Filter history by type"
              >
                {HISTORY_CATEGORIES.map((cat) => (
                  <option key={cat.key} value={cat.key}>
                    {cat.label} ({categoryCounts[cat.key] || 0})
                  </option>
                ))}
              </select>
            </label>

            <label className="telecaller-history-filter-field">
              <span>Attendance Month</span>
              <select
                value={selectedMonth}
                onChange={(event) => {
                  setSelectedMonth(event.target.value)
                  setCurrentPage(1)
                }}
                aria-label="Select history month"
              >
                {monthOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="telecaller-history-toolbar-meta">
            <span className="telecaller-history-count-pill">
              {isLoading ? 'Loading…' : `${totalItems} ${totalItems === 1 ? 'record' : 'records'}`}
            </span>
          </div>
        </div>

        {isLoading ? (
          <p className="telecaller-history-empty" role="status">Loading history…</p>
        ) : totalItems === 0 ? (
          <p className="telecaller-history-empty" role="status">
            No {selectedCategory === 'all' ? '' : `${selectedCategoryLabel.toLowerCase()} `}history records found.
          </p>
        ) : (
          <>
            <div className="telecaller-history-table-wrap">
              <table className="telecaller-history-table" aria-label="Telecaller history records">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Category</th>
                    <th scope="col">Record</th>
                    <th scope="col">Details</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedItems.map((item) => (
                    <tr key={item.id}>
                      <td className="telecaller-history-date-cell">{item.dateLabel}</td>
                      <td>
                        <span className={`telecaller-history-cat tone-${item.category}`}>
                          {item.categoryLabel}
                        </span>
                      </td>
                      <td className="telecaller-history-record-cell">
                        <strong>{item.title}</strong>
                      </td>
                      <td className="telecaller-history-detail-cell">
                        {item.detail || '—'}
                      </td>
                      <td className="telecaller-history-status-cell">
                        <span className={`telecaller-history-status is-${item.statusTone}`}>
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <nav className="telecaller-history-pagination" aria-label="History pagination">
              <div className="telecaller-history-pagination-info">
                <span>
                  Showing <strong>{firstItem}–{lastItem}</strong> of <strong>{totalItems}</strong>
                </span>
                <label className="telecaller-history-page-size">
                  <span>Rows</span>
                  <select
                    value={pageSize}
                    onChange={(event) => {
                      setPageSize(Number(event.target.value))
                      setCurrentPage(1)
                    }}
                    aria-label="Rows per page"
                  >
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <option key={size} value={size}>{size}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="telecaller-history-pagination-controls">
                <button
                  type="button"
                  className="telecaller-history-page-btn"
                  disabled={safePage === 1}
                  onClick={() => setCurrentPage(safePage - 1)}
                  aria-label="Previous page"
                >
                  Previous
                </button>

                <div className="telecaller-history-page-numbers">
                  {paginationItems.map((item) => (
                    typeof item === 'number' ? (
                      <button
                        key={item}
                        type="button"
                        className={`telecaller-history-page-num${item === safePage ? ' is-active' : ''}`}
                        onClick={() => setCurrentPage(item)}
                        aria-label={`Page ${item}`}
                        aria-current={item === safePage ? 'page' : undefined}
                      >
                        {item}
                      </button>
                    ) : (
                      <span key={item} className="telecaller-history-page-ellipsis" aria-hidden="true">…</span>
                    )
                  ))}
                </div>

                <button
                  type="button"
                  className="telecaller-history-page-btn"
                  disabled={safePage === totalPages}
                  onClick={() => setCurrentPage(safePage + 1)}
                  aria-label="Next page"
                >
                  Next
                </button>
              </div>
            </nav>
          </>
        )}
      </div>
    </section>
  )
}
