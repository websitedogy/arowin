import { useEffect, useState } from 'react'
import { apiRequest } from '../../api'
import formatDateTime from '../../utils/formatDateTime'
import { formatCurrency } from '../../utils/formatters'

const currency = (amount) => amount === null ? '—' : formatCurrency(amount)

const formatTime = (dateTime) => dateTime
  ? formatDateTime(dateTime, 'en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }, { assumedOffset: '+05:30' })
  : '—'

function monthLabel(month) {
  const [year, value] = month.split('-').map(Number)
  return new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date(year, value - 1, 1))
}

function shiftMonth(month, offset) {
  const [year, value] = month.split('-').map(Number)
  const shifted = new Date(year, value - 1 + offset, 1)
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}`
}

const statusLabels = {
  present: 'Present',
  H: 'Paid holiday',
  incomplete: 'Incomplete',
  leave: 'Approved leave · Unpaid',
  absent: 'Absent',
  pending: 'Pending',
  future: '—',
  'not-joined': '—',
}

const compactStatusLabels = {
  present: 'P',
  H: 'H',
  incomplete: '!',
  leave: 'L',
  absent: 'A',
  pending: '…',
  future: '',
  'not-joined': '',
}

export default function AttendanceHistory({ initialMonth, refreshToken }) {
  const [month, setMonth] = useState(initialMonth || '')
  const [history, setHistory] = useState(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    if (initialMonth) setMonth(initialMonth)
  }, [initialMonth])

  useEffect(() => {
    if (!month) return undefined

    let active = true
    setIsLoading(true)
    setError('')
    apiRequest(`/attendance/history?month=${encodeURIComponent(month)}`)
      .then((result) => {
        if (active) setHistory(result.history)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [month, refreshToken])

  if (!month) return null

  const firstDay = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1)
  const leadingCells = (firstDay.getDay() + 6) % 7
  const currentMonth = initialMonth || month
  const canGoForward = month < currentMonth

  return (
    <section className="attendance-history">
      <div className="attendance-history-heading">
        <span className="mini-label">Attendance record</span>
        <div className="attendance-history-month-nav">
          <button type="button" onClick={() => setMonth((value) => shiftMonth(value, -1))} aria-label="Previous month">‹</button>
          <label className="attendance-history-month-picker">
            <span className="visually-hidden">Select attendance month and year</span>
            <input
              type="month"
              value={month}
              max={currentMonth}
              onChange={(event) => {
                if (event.target.value) setMonth(event.target.value)
              }}
            />
          </label>
          <button type="button" onClick={() => setMonth((value) => shiftMonth(value, 1))} disabled={!canGoForward} aria-label="Next month">›</button>
        </div>
      </div>

      {error && <p className="budget-error" role="alert">{error}</p>}
      {isLoading ? (
        <p className="attendance-loading" role="status">Loading attendance history…</p>
      ) : history ? (
        <>
          <div className="attendance-calendar" aria-label={`${monthLabel(month)} attendance calendar`}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
              <span className="attendance-calendar-weekday" key={day}>{day}</span>
            ))}
            {Array.from({ length: leadingCells }, (_, index) => (
              <span className="attendance-calendar-blank" key={`blank-${index}`} />
            ))}
            {history.days.map((day) => (
              <div
                className={`attendance-calendar-day is-${day.status}`}
                key={day.date}
                title={`${day.date} · ${day.holidayName ? `${day.holidayName} · Paid holiday` : statusLabels[day.status] || 'Unknown'}`}
                aria-label={`${day.date}: ${day.holidayName ? `${day.holidayName} · Paid holiday` : statusLabels[day.status] || 'Unknown'}`}
              >
                <strong>{Number(day.date.slice(-2))}</strong>
                <span className="attendance-calendar-day-label">{statusLabels[day.status]}</span>
                <span className="attendance-calendar-day-short" aria-hidden="true">{compactStatusLabels[day.status]}</span>
              </div>
            ))}
          </div>
          <div className="attendance-calendar-legend" role="list" aria-label="Attendance status guide">
            <span role="listitem" title="Present" aria-label="Present"><i className="is-present" />Present</span>
            <span role="listitem" title="Paid holiday" aria-label="Paid holiday"><i className="is-holiday" />Holiday</span>
            <span role="listitem" title="Incomplete attendance" aria-label="Incomplete attendance"><i className="is-incomplete" />Incomplete</span>
            <span role="listitem" title="Absent" aria-label="Absent"><i className="is-absent" />Absent</span>
            <span role="listitem" title="Approved leave · Unpaid" aria-label="Approved leave, unpaid"><i className="is-leave" />Leave · unpaid</span>
          </div>

          <div className="attendance-history-table-wrap">
            <table className="attendance-history-table">
              <thead>
                <tr><th>Date</th><th>Status</th><th>Check-in</th><th>Check-out</th><th>Late deduction</th><th>Activity bonus</th><th>On-time bonus</th><th>Earned</th></tr>
              </thead>
              <tbody>
                {history.days.map((day) => (
                  <tr key={day.date}>
                    <td data-label="Date">{new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short' }).format(new Date(`${day.date}T00:00:00`))}</td>
                    <td data-label="Status">
                      <span
                        className={`attendance-history-status is-${day.status}`}
                        title={day.status === 'H' ? day.isSunday ? 'Sunday · Paid holiday' : day.holidayName || 'Paid holiday' : undefined}
                        aria-label={day.status === 'H'
                          ? day.isSunday
                            ? 'Sunday · Paid holiday'
                            : `Paid holiday${day.holidayName ? ` · ${day.holidayName}` : ''}`
                          : undefined}
                      >
                        {day.status === 'H' ? day.isSunday ? 'Sunday' : 'H' : statusLabels[day.status]}
                      </span>
                    </td>
                    <td data-label="Check-in">{formatTime(day.checkInAt)}</td>
                    <td data-label="Check-out">{formatTime(day.checkOutAt)}</td>
                    <td data-label="Late deduction">{day.lateDeduction ? currency(day.lateDeduction) : '—'}</td>
                    <td data-label="Activity bonus">{day.activityBonus ? currency(day.activityBonus) : '—'}</td>
                    <td data-label="On-time bonus">{day.onTimeBonus ? currency(day.onTimeBonus) : '—'}</td>
                    <td data-label="Earned">{currency(day.earned)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </section>
  )
}
