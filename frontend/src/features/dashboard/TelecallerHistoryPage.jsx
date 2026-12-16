import { useEffect, useMemo, useState } from 'react'
import { apiRequest } from '../../api'
import formatDateTime from '../../utils/formatDateTime'
import { formatCurrency, formatUsdt } from '../../utils/formatters'
import Icon from './components/Icon'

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

export default function TelecallerHistoryPage({ user }) {
  const monthOptions = useMemo(() => buildMonthOptions(), [])
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentIstMonth())
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)
  const [historyState, setHistoryState] = useState({
    loadedKey: '',
    items: [],
  })

  const currentKey = `${user?.id || 'guest'}::${selectedMonth}::${refreshTick}`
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
    const q = searchQuery.trim().toLowerCase()
    return historyState.items.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false
      if (!q) return true
      return [item.categoryLabel, item.title, item.detail, item.status, item.dateLabel]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [historyState.items, searchQuery, selectedCategory])

  return (
    <section className="telecaller-history-page" aria-label="Telecaller history">
      <header className="telecaller-history-header">
        <div className="telecaller-history-title-copy">
          <span className="mini-label">Telecaller Workspace</span>
          <h1>History</h1>
        </div>
        <div className="telecaller-history-header-actions">
          <button
            type="button"
            className={`telecaller-history-search-toggle${isSearchOpen ? ' is-active' : ''}`}
            onClick={() => {
              if (isSearchOpen) {
                setSearchQuery('')
                setIsSearchOpen(false)
              } else {
                setIsSearchOpen(true)
              }
            }}
            aria-label={isSearchOpen ? 'Close history search' : 'Search history'}
            aria-expanded={isSearchOpen}
            title="Search history"
          >
            <Icon name={isSearchOpen ? 'close' : 'search'} size={16} />
          </button>
          <button
            type="button"
            className="telecaller-history-refresh-btn"
            onClick={() => setRefreshTick((value) => value + 1)}
            disabled={isLoading}
            aria-label="Refresh history"
          >
            <Icon name="refresh" size={15} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <div className="telecaller-history-controls">
        <label className="telecaller-history-filter-field">
          <span>Filter History</span>
          <select
            value={selectedCategory}
            onChange={(event) => setSelectedCategory(event.target.value)}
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
            onChange={(event) => setSelectedMonth(event.target.value)}
            aria-label="Select history month"
          >
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </label>
      </div>

      {isSearchOpen && (
        <div className="telecaller-history-search-bar">
          <Icon name="search" size={15} />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search ID, name, status…"
            aria-label="Search history records"
            autoFocus
          />
          {searchQuery && (
            <button
              type="button"
              className="telecaller-history-search-clear"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
            >
              ×
            </button>
          )}
        </div>
      )}

      <div className="telecaller-history-list">
        {isLoading ? (
          <p className="telecaller-history-empty" role="status">Loading history…</p>
        ) : filteredItems.length === 0 ? (
          <p className="telecaller-history-empty" role="status">
            No {selectedCategory === 'all' ? '' : `${HISTORY_CATEGORIES.find((c) => c.key === selectedCategory)?.label.toLowerCase()} `}history records found.
          </p>
        ) : (
          filteredItems.map((item) => (
            <article className="telecaller-history-card" key={item.id}>
              <div className="telecaller-history-card-top">
                <span className={`telecaller-history-cat tone-${item.category}`}>{item.categoryLabel}</span>
                <span className={`telecaller-history-status is-${item.statusTone}`}>{item.status}</span>
              </div>
              <strong className="telecaller-history-card-title">{item.title}</strong>
              <p className="telecaller-history-card-detail">{item.detail}</p>
              <small className="telecaller-history-card-date">{item.dateLabel}</small>
            </article>
          ))
        )}
      </div>
    </section>
  )
}
