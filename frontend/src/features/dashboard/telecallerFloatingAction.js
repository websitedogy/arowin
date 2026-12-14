/**
 * Normalize an HH:MM or HH:MM:SS clock string to HH:MM:SS.
 */
function normalizeClockTime(value, fallback) {
  const raw = typeof value === 'string' && value.trim() ? value.trim() : fallback
  const parts = raw.split(':')
  const hour = String(parts[0] ?? '00').padStart(2, '0')
  const minute = String(parts[1] ?? '00').padStart(2, '0')
  const second = String(parts[2] ?? '00').padStart(2, '0')
  return `${hour}:${minute}:${second}`
}

/**
 * Format an epoch timestamp in office time (Asia/Kolkata) as 24-hour HH:MM:SS.
 */
export function formatOfficeClockTime(serverClock, nowMs = Date.now()) {
  const effectiveMs = serverClock?.serverTime
    ? Date.parse(serverClock.serverTime) + (nowMs - serverClock.syncedAt)
    : nowMs
  return new Date(effectiveMs).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Kolkata',
  })
}

/**
 * Determine which bottom-right floating action (Attendance or Daily Activities)
 * should appear for a Telecaller based on attendance status and current office time.
 */
export function resolveTelecallerFloatingAction(attendance, nowInOfficeTime) {
  if (!attendance || !nowInOfficeTime) return null
  if (attendance.todayIsHoliday || attendance.todayIsSunday || attendance.todayIsApprovedLeave) {
    return null
  }

  const today = attendance.today
  const checkedIn = Boolean(today?.checkedInAt)
  const checkedOut = Boolean(today?.checkedOutAt)

  if (checkedOut) {
    return null
  }

  const checkInFrom = normalizeClockTime(attendance.checkInFrom, '00:00:00')
  const checkInUntil = normalizeClockTime(attendance.checkInUntil, '10:30:00')
  const checkoutFrom = normalizeClockTime(attendance.checkoutFrom, '17:30:00')

  if (!checkedIn) {
    const checkInOpen = nowInOfficeTime >= checkInFrom && nowInOfficeTime < checkInUntil
    if (!checkInOpen) return null
    return {
      kind: 'attendance',
      mode: 'check-in',
      label: 'Attendance',
      hint: 'Check In',
      path: '/telecaller/attendance',
      icon: 'calendar',
      ariaLabel: 'Mark morning attendance check-in',
    }
  }

  if (nowInOfficeTime >= checkoutFrom) {
    return {
      kind: 'attendance',
      mode: 'check-out',
      label: 'Attendance',
      hint: 'Check Out',
      path: '/telecaller/attendance',
      icon: 'clock',
      ariaLabel: 'Mark evening attendance check-out',
    }
  }

  return {
    kind: 'daily-activities',
    mode: 'daily-activities',
    label: 'Daily Activities',
    hint: 'Today Task',
    path: '/telecaller/daily-activities',
    icon: 'file',
    ariaLabel: 'Open Daily Activities',
  }
}
