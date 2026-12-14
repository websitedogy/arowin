import { describe, expect, it } from 'vitest'
import { resolveTelecallerFloatingAction } from './telecallerFloatingAction.js'

const baseAttendance = {
  checkInFrom: '00:00:00',
  checkInUntil: '10:30:00',
  checkoutFrom: '17:30:00',
  todayIsHoliday: false,
  todayIsSunday: false,
  todayIsApprovedLeave: false,
  today: null,
}

describe('resolveTelecallerFloatingAction', () => {
  it('shows morning attendance check-in during the morning window before check-in', () => {
    const action = resolveTelecallerFloatingAction(baseAttendance, '09:15:00')
    expect(action).toMatchObject({
      kind: 'attendance',
      mode: 'check-in',
      path: '/telecaller/attendance',
    })
  })

  it('hides check-in after the morning window closes if not checked in', () => {
    expect(resolveTelecallerFloatingAction(baseAttendance, '10:30:00')).toBeNull()
  })

  it('switches to Daily Activities after morning check-in until evening check-out time', () => {
    const checkedInAttendance = {
      ...baseAttendance,
      today: { checkedInAt: '2026-12-14 09:15:00', checkedOutAt: null },
    }
    const action = resolveTelecallerFloatingAction(checkedInAttendance, '12:30:00')
    expect(action).toMatchObject({
      kind: 'daily-activities',
      mode: 'daily-activities',
      path: '/telecaller/daily-activities',
    })
  })

  it('automatically switches back to Attendance check-out in the evening', () => {
    const checkedInAttendance = {
      ...baseAttendance,
      today: { checkedInAt: '2026-12-14 09:15:00', checkedOutAt: null },
    }
    const action = resolveTelecallerFloatingAction(checkedInAttendance, '17:30:00')
    expect(action).toMatchObject({
      kind: 'attendance',
      mode: 'check-out',
      path: '/telecaller/attendance',
    })
  })

  it('hides completely after evening logout check-out is marked', () => {
    const completedAttendance = {
      ...baseAttendance,
      today: {
        checkedInAt: '2026-12-14 09:15:00',
        checkedOutAt: '2026-12-14 18:05:00',
      },
    }
    expect(resolveTelecallerFloatingAction(completedAttendance, '18:10:00')).toBeNull()
  })

  it('hides on holidays, Sundays, and approved leave', () => {
    expect(resolveTelecallerFloatingAction({ ...baseAttendance, todayIsSunday: true }, '09:15:00')).toBeNull()
    expect(resolveTelecallerFloatingAction({ ...baseAttendance, todayIsHoliday: true }, '09:15:00')).toBeNull()
    expect(resolveTelecallerFloatingAction({ ...baseAttendance, todayIsApprovedLeave: true }, '09:15:00')).toBeNull()
  })
})
