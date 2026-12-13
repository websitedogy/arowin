import { useEffect, useState } from 'react'
import { apiRequest } from '../../api'
import { formatCurrency, formatDateTime, formatUsdt } from '../../utils/formatters'
import Icon from './components/Icon'

const WORKSPACE_SECTIONS = [
  { id: 'appointment-letter', number: '01', title: 'Appointment Letter', subtitle: 'Official offer & employment record', icon: 'file', tone: 'blue' },
  { id: 'employee-id-card', number: '02', title: 'Employee ID Card', subtitle: 'Verified corporate identity badge', icon: 'idCard', tone: 'sky' },
  { id: 'job-responsibilities', number: '03', title: 'Job Responsibilities', subtitle: 'Role scope, KPIs & daily mandate', icon: 'briefcase', tone: 'indigo' },
  { id: 'salary-structure', number: '04', title: 'Salary Structure', subtitle: 'Monthly compensation & payroll rules', icon: 'wallet', tone: 'emerald' },
  { id: 'incentive-policy', number: '05', title: 'Incentive Policy', subtitle: 'USDT unlock packages & approval rules', icon: 'award', tone: 'amber' },
  { id: 'attendance-policy', number: '06', title: 'Attendance Policy', subtitle: 'Shift timings, GPS & leave policy', icon: 'calendar', tone: 'teal' },
  { id: 'employee-rules', number: '07', title: 'Employee Rules', subtitle: 'Code of conduct & shift discipline', icon: 'clipboardCheck', tone: 'violet' },
  { id: 'regulations', number: '08', title: 'Regulations', subtitle: 'Compliance, KYC & zero-tolerance norms', icon: 'shieldCheck', tone: 'slate' },
  { id: 'confidentiality-agreement', number: '09', title: 'Confidentiality Agreement', subtitle: 'Non-disclosure & data protection NDA', icon: 'lock', tone: 'rose' },
]

function formatCalendarDate(value) {
  if (!value) return 'Not configured'
  const parsed = new Date(value.includes('T') ? value : `${value}T00:00:00+05:30`)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(parsed)
}

function formatTime12h(value) {
  if (!value) return '—'
  const [hourText, minuteText = '00'] = String(value).split(':')
  const hour = Number(hourText)
  if (!Number.isFinite(hour)) return value
  const period = hour >= 12 ? 'PM' : 'AM'
  const hour12 = hour % 12 || 12
  return `${hour12}:${minuteText.padStart(2, '0')} ${period}`
}

function daysInCurrentMonth() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
}

export default function TelecallerWorkspacePage({ user, onNavigate }) {
  const [activeId, setActiveId] = useState(null)
  const [profile, setProfile] = useState(user)
  const [attendance, setAttendance] = useState(null)
  const [packages, setPackages] = useState([])
  const [joiningLetter, setJoiningLetter] = useState(null)
  const [photoUrl, setPhotoUrl] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let active = true
    Promise.allSettled([
      apiRequest('/auth/me'),
      apiRequest('/attendance/me'),
      apiRequest('/sales/packages'),
      apiRequest('/telecaller/joining-letter'),
    ])
      .then(([meRes, attRes, pkgRes, letterRes]) => {
        if (!active) return
        if (meRes.status === 'fulfilled' && meRes.value?.user) {
          setProfile(meRes.value.user)
        }
        if (attRes.status === 'fulfilled' && attRes.value?.attendance) {
          setAttendance(attRes.value.attendance)
        }
        if (pkgRes.status === 'fulfilled' && Array.isArray(pkgRes.value?.packages)) {
          setPackages(pkgRes.value.packages)
        }
        if (letterRes.status === 'fulfilled') {
          setJoiningLetter(letterRes.value?.joiningLetter || null)
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const profileImageName = profile?.profileImage || user?.profileImage || ''
  useEffect(() => {
    if (!profileImageName) return undefined
    let active = true
    let objectUrl = ''

    apiRequest(`/auth/profile-image?v=${encodeURIComponent(profileImageName)}`, { responseType: 'blob' })
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setPhotoUrl(objectUrl)
      })
      .catch(() => {})

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [profileImageName])

  const activeIndex = WORKSPACE_SECTIONS.findIndex((item) => item.id === activeId)
  const activeSection = activeIndex >= 0 ? WORKSPACE_SECTIONS[activeIndex] : null
  const employeeName = profile?.name || user?.name || 'Employee'
  const employeeId = profile?.employeeId || user?.employeeId || 'Pending'
  const employeeEmail = profile?.email || user?.email || 'Not recorded'
  const employeeMobile = profile?.mobileNumber || profile?.mobile || user?.mobileNumber || 'Not recorded'
  const joiningDate = attendance?.joiningDate || profile?.joiningDate || null
  const monthlySalary = attendance?.monthlySalary ?? null
  const dailySalary = attendance?.dailySalary ?? (monthlySalary !== null ? monthlySalary / daysInCurrentMonth() : null)
  const officeAddress = attendance?.officeAddress || 'Assigned Arowin Office Location'
  const officeRadius = attendance?.officeRadiusMeters ?? 100
  const onTimeBonus = attendance?.onTimeBonusAmount ?? 0
  const lateDeduction = attendance?.lateDeductionAmount ?? 0
  const checkInFrom = formatTime12h(attendance?.checkInFrom || '09:00')
  const checkInUntil = formatTime12h(attendance?.checkInUntil || '18:00')
  const lateAfter = formatTime12h(attendance?.lateAfter || '09:30')
  const checkoutFrom = formatTime12h(attendance?.checkoutFrom || '18:00')

  return (
    <section className="telecaller-workspace-docs">
      <header className="workspace-docs-hero">
        <div className="workspace-docs-hero-copy">
          <span className="mini-label">AROWIN · TELECALLER WORKSPACE</span>
          <h1>Employee Documents &amp; Policies</h1>
          <p>
            Official employment records, compensation structure, compliance guidelines, and agreements for{' '}
            <strong>{employeeName}</strong>.
          </p>
        </div>
      </header>

      {!activeSection ? (
        <div className="workspace-boxes-grid" aria-label="Workspace documents">
          {WORKSPACE_SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              className={`workspace-box-card tone-${section.tone}`}
              onClick={() => setActiveId(section.id)}
            >
              <div className="workspace-box-top">
                <span className="workspace-box-icon">
                  <Icon name={section.icon} size={24} />
                </span>
                <span className="workspace-box-num">{section.number}</span>
              </div>
              <div className="workspace-box-body">
                <h2>{section.title}</h2>
                <p>{section.subtitle}</p>
              </div>
              <div className="workspace-box-footer">
                <span className="workspace-box-action">
                  Open Document <Icon name="arrow" size={14} />
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="workspace-detail-view">
          <div className="workspace-detail-topbar">
            <button
              type="button"
              className="workspace-back-btn"
              onClick={() => setActiveId(null)}
            >
              <Icon name="back" size={16} />
              <span>All Workspace Documents</span>
            </button>
            <div className="workspace-detail-pager">
              <button
                type="button"
                className="workspace-action-secondary"
                disabled={activeIndex <= 0}
                onClick={() => setActiveId(WORKSPACE_SECTIONS[activeIndex - 1].id)}
              >
                <Icon name="back" size={14} /> Previous
              </button>
              <button
                type="button"
                className="workspace-action-secondary"
                disabled={activeIndex >= WORKSPACE_SECTIONS.length - 1}
                onClick={() => setActiveId(WORKSPACE_SECTIONS[activeIndex + 1].id)}
              >
                Next <Icon name="arrow" size={14} />
              </button>
            </div>
          </div>

          <article className="workspace-docs-viewer" aria-label={activeSection.title}>
            <header className="workspace-doc-header">
              <div className="workspace-doc-brand">
                <span className="workspace-doc-badge">DOC {activeSection.number}</span>
                <div>
                  <span className="workspace-doc-eyebrow">AROWIN GLOBAL · HUMAN RESOURCES</span>
                  <h2>{activeSection.title}</h2>
                  <p>{activeSection.subtitle}</p>
                </div>
              </div>
              <div className="workspace-doc-ref">
                <small>Reference</small>
                <strong>ARW-{activeSection.number}-{employeeId}</strong>
              </div>
            </header>

            {isLoading ? (
              <p className="workspace-doc-loading" role="status">Loading workspace records…</p>
            ) : (
              <div className="workspace-doc-body">
              {activeSection.id === 'appointment-letter' && (
                <div className="workspace-letter-sheet">
                  <div className="workspace-letter-meta">
                    <div><span>Employee Name</span><strong>{employeeName}</strong></div>
                    <div><span>Employee ID</span><strong>{employeeId}</strong></div>
                    <div><span>Designation</span><strong>Telecaller</strong></div>
                    <div><span>Date of Joining</span><strong>{formatCalendarDate(joiningDate)}</strong></div>
                    <div><span>Work Location</span><strong>{officeAddress}</strong></div>
                    <div>
                      <span>Monthly Compensation</span>
                      <strong>{monthlySalary !== null ? formatCurrency(monthlySalary) : 'Configured by HR'}</strong>
                    </div>
                  </div>

                  <div className="workspace-prose">
                    <p>Dear <strong>{employeeName}</strong>,</p>
                    <p>
                      Welcome to <strong>AROWIN</strong>. Pursuant to your selection and onboarding verification, we are
                      pleased to confirm your appointment as a <strong>Telecaller</strong> (Employee ID:{' '}
                      <strong>{employeeId}</strong>), effective from{' '}
                      <strong>{formatCalendarDate(joiningDate)}</strong>.
                    </p>
                    <ol>
                      <li>
                        <strong>Role &amp; Reporting:</strong> You will report to your assigned Team Leader and the Sub
                        Editor administration team, executing outbound client communications, lead qualification, and
                        verified package unlock assistance.
                      </li>
                      <li>
                        <strong>Compensation &amp; Incentives:</strong> Your monthly fixed salary is{' '}
                        {monthlySalary !== null ? <strong>{formatCurrency(monthlySalary)}</strong> : 'administered per HR payroll setup'},
                        payable in accordance with recorded attendance and verification rules, in addition to eligible
                        USDT package incentives upon Sub Editor approval.
                      </li>
                      <li>
                        <strong>Onboarding &amp; KYC Compliance:</strong> Continuation of employment requires valid
                        Employee KYC documentation (Aadhaar, PAN, and bank details) and adherence to company policies.
                      </li>
                      <li>
                        <strong>Signed Copy Status:</strong>{' '}
                        {joiningLetter
                          ? `Uploaded (${joiningLetter.name} on ${formatDateTime(joiningLetter.uploadedAt)}).`
                          : 'Please upload your signed appointment / joining letter in the Joining Letter section.'}
                      </li>
                    </ol>
                  </div>

                  <div className="workspace-doc-footer-actions">
                    <button
                      type="button"
                      className="workspace-action-primary"
                      onClick={() => onNavigate('/telecaller/joining-letter')}
                    >
                      <Icon name="file" size={16} />
                      <span>{joiningLetter ? 'View / Replace Uploaded Letter' : 'Upload Signed Joining Letter'}</span>
                    </button>
                  </div>
                </div>
              )}

              {activeSection.id === 'employee-id-card' && (
                <div className="workspace-id-stage">
                  <div className="workspace-id-card">
                    <div className="workspace-id-card-top">
                      <div className="workspace-id-brand">
                        <span className="workspace-id-logo">A</span>
                        <div>
                          <strong>AROWIN</strong>
                          <small>OFFICIAL EMPLOYEE IDENTITY</small>
                        </div>
                      </div>
                      <span className="workspace-id-status">ACTIVE</span>
                    </div>

                    <div className="workspace-id-card-main">
                      <div className="workspace-id-avatar">
                        {photoUrl ? (
                          <img src={photoUrl} alt={`${employeeName} portrait`} />
                        ) : (
                          <span>{employeeName.slice(0, 1).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="workspace-id-identity">
                        <h3>{employeeName}</h3>
                        <span className="workspace-id-role">Telecaller</span>
                        <div className="workspace-id-code">
                          <small>EMPLOYEE ID</small>
                          <strong>{employeeId}</strong>
                        </div>
                      </div>
                    </div>

                    <dl className="workspace-id-details">
                      <div><dt>Joined</dt><dd>{formatCalendarDate(joiningDate)}</dd></div>
                      <div><dt>Mobile</dt><dd>{employeeMobile}</dd></div>
                      <div><dt>Email</dt><dd>{employeeEmail}</dd></div>
                      <div className="is-full"><dt>Office</dt><dd>{officeAddress}</dd></div>
                    </dl>

                    <div className="workspace-id-card-foot">
                      <span>Authorized by Arowin Administration</span>
                      <span>Valid for active staff</span>
                    </div>
                  </div>

                  <div className="workspace-id-notes">
                    <h3>Identity Card Guidelines</h3>
                    <ul>
                      <li>Your 6-digit Employee ID (<strong>{employeeId}</strong>) is your primary portal login credential.</li>
                      <li>Keep your profile photograph updated with a clear portrait for official verification.</li>
                      <li>This digital ID card is valid solely during active employment with Arowin.</li>
                    </ul>
                    <button
                      type="button"
                      className="workspace-action-secondary"
                      onClick={() => onNavigate('/telecaller/profile')}
                    >
                      <Icon name="user" size={16} />
                      <span>Update Profile Photo</span>
                    </button>
                  </div>
                </div>
              )}

              {activeSection.id === 'job-responsibilities' && (
                <div className="workspace-policy-grid">
                  <div className="workspace-policy-card">
                    <h3>1. Outbound Calling &amp; Client Guidance</h3>
                    <p>
                      Conduct structured outbound calls and timely follow-ups with prospective customers, clearly
                      explaining Arowin packages, onboarding steps, and platform benefits using approved company
                      presentations (PPT).
                    </p>
                  </div>
                  <div className="workspace-policy-card">
                    <h3>2. Lead Management &amp; CRM Discipline</h3>
                    <p>
                      Log every new inquiry accurately in <strong>Leads Entry</strong> with valid customer contact
                      details, call outcomes, and follow-up schedules so your Team Leader has real-time pipeline visibility.
                    </p>
                  </div>
                  <div className="workspace-policy-card">
                    <h3>3. Emergency &amp; Unlock Sales Processing</h3>
                    <p>
                      Complete assigned <strong>Emergency Sales</strong> targets within the stipulated timeframe to
                      unlock regular sales submissions. Verify every customer ID against active Arowin Global records
                      and complete email OTP verification prior to submission.
                    </p>
                  </div>
                  <div className="workspace-policy-card">
                    <h3>4. Daily Platform Activities</h3>
                    <p>
                      Submit authentic daily platform activity proofs (screenshots and short clips) under{' '}
                      <strong>Daily Activities</strong> before shift close for Sub Editor review and verification.
                    </p>
                  </div>
                  <div className="workspace-policy-card is-wide">
                    <h3>5. Quality, Escalation &amp; Team Coordination</h3>
                    <ul>
                      <li>Coordinate closely with your assigned Team Leader during daily briefings and target reviews.</li>
                      <li>Escalate technical, payout, or customer account issues promptly through <strong>Support</strong> tickets.</li>
                      <li>Maintain courteous, transparent communication without making unauthorized financial guarantees.</li>
                    </ul>
                  </div>
                </div>
              )}

              {activeSection.id === 'salary-structure' && (
                <div className="workspace-stack">
                  <div className="workspace-kpi-grid">
                    <div className="workspace-kpi-box">
                      <span>Monthly Base Salary</span>
                      <strong>{monthlySalary !== null ? formatCurrency(monthlySalary) : 'Pending Setup'}</strong>
                      <small>Configured in HR Salary Setup</small>
                    </div>
                    <div className="workspace-kpi-box">
                      <span>Daily Pro-Rata Rate</span>
                      <strong>{dailySalary !== null ? formatCurrency(dailySalary) : '—'}</strong>
                      <small>Monthly salary ÷ days in month</small>
                    </div>
                    <div className="workspace-kpi-box">
                      <span>On-Time Bonus</span>
                      <strong>{formatCurrency(onTimeBonus)}</strong>
                      <small>Per eligible check-in by {lateAfter}</small>
                    </div>
                    <div className="workspace-kpi-box">
                      <span>Late Check-In Deduction</span>
                      <strong>{formatCurrency(lateDeduction)}</strong>
                      <small>Applied after {lateAfter} check-in</small>
                    </div>
                  </div>

                  <div className="workspace-prose">
                    <h3>Compensation &amp; Payroll Terms</h3>
                    <ul>
                      <li>
                        <strong>Pro-Rata Attendance Basis:</strong> Base salary accrues daily based on verified
                        check-in/check-out attendance from your configured joining date (
                        <strong>{formatCalendarDate(joiningDate)}</strong>).
                      </li>
                      <li>
                        <strong>Sundays &amp; Holidays:</strong> Official company holidays and Sundays are accounted for
                        in the monthly attendance ledger unless marked absent on adjacent working terms.
                      </li>
                      <li>
                        <strong>Salary Advances &amp; Deductions:</strong> Any approved salary advances or late
                        check-in deductions are reconciled transparently in your monthly payable balance.
                      </li>
                      <li>
                        <strong>Bank Settlement:</strong> Ensure your <strong>Employee KYC</strong> bank details
                        (Account Number and IFSC) are verified and up to date for timely payouts.
                      </li>
                    </ul>
                  </div>

                  <div className="workspace-doc-footer-actions">
                    <button type="button" className="workspace-action-primary" onClick={() => onNavigate('/telecaller/income')}>
                      <Icon name="wallet" size={16} />
                      <span>Open My Income</span>
                    </button>
                    <button type="button" className="workspace-action-secondary" onClick={() => onNavigate('/telecaller/kyc')}>
                      <Icon name="file" size={16} />
                      <span>Review Employee KYC</span>
                    </button>
                  </div>
                </div>
              )}

              {activeSection.id === 'incentive-policy' && (
                <div className="workspace-stack">
                  <div className="workspace-prose">
                    <h3>Performance Incentive Framework</h3>
                    <p>
                      Telecallers earn performance incentives in <strong>USDT</strong> on verified and approved unlock
                      package sales, in addition to daily activity bonuses configured by administration.
                    </p>
                  </div>

                  <div className="workspace-table-wrap">
                    <table className="workspace-policy-table">
                      <thead>
                        <tr>
                          <th>Unlock Package</th>
                          <th>Incentive Payout</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {packages.length ? packages.map((pkg) => (
                          <tr key={pkg.packageAmount}>
                            <td><strong>{formatUsdt(pkg.packageAmount)}</strong></td>
                            <td>
                              {pkg.isConfigured && pkg.incentiveAmount !== null
                                ? <strong className="workspace-accent-text">{formatUsdt(pkg.incentiveAmount)}</strong>
                                : 'Pending configuration'}
                            </td>
                            <td>
                              <span className={`workspace-pill ${pkg.isConfigured ? 'is-ok' : 'is-muted'}`}>
                                {pkg.isConfigured ? 'Active' : 'Not set'}
                              </span>
                            </td>
                          </tr>
                        )) : (
                          <tr>
                            <td colSpan="3">Unlock package incentive slabs will appear here once configured by the Sub Editor.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="workspace-prose">
                    <h3>Eligibility &amp; Verification Rules</h3>
                    <ul>
                      <li><strong>Emergency Sales Prerequisite:</strong> Assigned Emergency Sales obligations must be completed before regular Unlock Sales submissions open.</li>
                      <li><strong>Verified Customer Lookup:</strong> Every submitted Customer ID must correspond to an active Arowin Global registration with an activated package.</li>
                      <li><strong>OTP &amp; Approval Gate:</strong> Sales submissions require email OTP verification and Sub Editor approval before incentive credit appears in <strong>My Incentives</strong>.</li>
                      <li><strong>Privacy Across Teams:</strong> Teammate leaderboards display employee names and deal closures only; customer identifiers remain confidential.</li>
                    </ul>
                  </div>

                  <div className="workspace-doc-footer-actions">
                    <button type="button" className="workspace-action-primary" onClick={() => onNavigate('/telecaller/incentives')}>
                      <Icon name="gift" size={16} />
                      <span>View My Incentives</span>
                    </button>
                  </div>
                </div>
              )}

              {activeSection.id === 'attendance-policy' && (
                <div className="workspace-stack">
                  <div className="workspace-kpi-grid">
                    <div className="workspace-kpi-box">
                      <span>Check-In Window</span>
                      <strong>{checkInFrom} – {checkInUntil}</strong>
                      <small>Asia/Kolkata (IST)</small>
                    </div>
                    <div className="workspace-kpi-box">
                      <span>On-Time Cutoff</span>
                      <strong>By {lateAfter}</strong>
                      <small>Bonus: {formatCurrency(onTimeBonus)}</small>
                    </div>
                    <div className="workspace-kpi-box">
                      <span>Check-Out Window</span>
                      <strong>From {checkoutFrom}</strong>
                      <small>Required to close shift</small>
                    </div>
                    <div className="workspace-kpi-box">
                      <span>Office Geofence</span>
                      <strong>Within {officeRadius} m</strong>
                      <small>{officeAddress}</small>
                    </div>
                  </div>

                  <div className="workspace-prose">
                    <h3>Attendance &amp; Leave Guidelines</h3>
                    <ul>
                      <li><strong>Location &amp; Selfie Verification:</strong> Both check-in and check-out require active GPS permission within the configured <strong>{officeRadius} m</strong> radius of the assigned office and a live verification selfie.</li>
                      <li><strong>Punctuality Bonus &amp; Late Policy:</strong> Checking in on or before <strong>{lateAfter}</strong> earns the configured on-time bonus (<strong>{formatCurrency(onTimeBonus)}</strong>). Check-ins after <strong>{lateAfter}</strong> incur a <strong>{formatCurrency(lateDeduction)}</strong> late deduction.</li>
                      <li><strong>Leave Requests:</strong> Planned or emergency absences must be submitted in advance through the <strong>Leave</strong> portal for Sub Editor approval. Attendance cannot be marked on approved leave dates or official holidays.</li>
                    </ul>
                  </div>

                  <div className="workspace-doc-footer-actions">
                    <button type="button" className="workspace-action-primary" onClick={() => onNavigate('/telecaller/attendance')}>
                      <Icon name="calendar" size={16} />
                      <span>Go to My Attendance</span>
                    </button>
                    <button type="button" className="workspace-action-secondary" onClick={() => onNavigate('/telecaller/leave')}>
                      <Icon name="file" size={16} />
                      <span>Apply for Leave</span>
                    </button>
                  </div>
                </div>
              )}

              {activeSection.id === 'employee-rules' && (
                <div className="workspace-prose">
                  <h3>Workplace Code of Conduct &amp; Rules</h3>
                  <ol>
                    <li>
                      <strong>Shift Punctuality &amp; Presence:</strong> Employees must report on schedule, complete both
                      check-in and check-out inside the designated office geofence, and remain available for assigned
                      calling blocks during working hours.
                    </li>
                    <li>
                      <strong>Honest Activity &amp; Lead Logging:</strong> All daily activity screenshots, call statistics,
                      and lead entries must reflect genuine work performed on the same shift. Duplicate, edited, or
                      recycled submissions are prohibited.
                    </li>
                    <li>
                      <strong>Professional Customer Communication:</strong> Always represent Arowin respectfully and
                      truthfully. Aggressive persuasion, misleading income promises, or unprofessional language with
                      clients or colleagues is strictly unacceptable.
                    </li>
                    <li>
                      <strong>Credential &amp; OTP Security:</strong> Never share your 6-digit Employee ID password,
                      session access, or email verification OTPs with any other employee or external third party.
                    </li>
                    <li>
                      <strong>Portal &amp; Device Hygiene:</strong> Sign out of shared workstations after duty hours and
                      report any suspected unauthorized access immediately via a Support ticket.
                    </li>
                  </ol>
                </div>
              )}

              {activeSection.id === 'regulations' && (
                <div className="workspace-prose">
                  <h3>Corporate Regulations &amp; Compliance Governance</h3>
                  <ol>
                    <li>
                      <strong>Mandatory KYC &amp; Identity Verification:</strong> Every active Telecaller must submit
                      authentic Aadhaar, PAN, and personal bank account details via Employee KYC. Mismatched or invalid
                      documents will suspend payout processing until rectified.
                    </li>
                    <li>
                      <strong>Zero-Tolerance Anti-Fraud Regulation:</strong> Submitting unverified customer IDs,
                      fabricating sales claims, manipulating GPS location, or attempting to bypass Emergency Sales or
                      OTP checks constitutes gross misconduct and may result in immediate termination and forfeiture of
                      unapproved incentives.
                    </li>
                    <li>
                      <strong>Financial &amp; Package Compliance:</strong> Telecallers may only reference official
                      unlock packages and authorized payment channels communicated by Arowin management. Collecting
                      personal transfers from customers into private accounts is strictly forbidden.
                    </li>
                    <li>
                      <strong>Absence &amp; Leave Regulation:</strong> Unapproved absence without a formal Leave request
                      for consecutive working days is treated as unauthorized leave and reviewed by HR administration.
                    </li>
                    <li>
                      <strong>Disciplinary &amp; Escalation Channel:</strong> Policy violations are reviewed by the Sub
                      Editor administration. Employees may submit clarifications or formal workplace grievances at any
                      time through <strong>Support</strong> tickets.
                    </li>
                  </ol>
                </div>
              )}

              {activeSection.id === 'confidentiality-agreement' && (
                <div className="workspace-stack">
                  <div className="workspace-letter-meta">
                    <div><span>Employee Party</span><strong>{employeeName}</strong></div>
                    <div><span>Employee ID</span><strong>{employeeId}</strong></div>
                    <div><span>Email</span><strong>{employeeEmail}</strong></div>
                    <div><span>Effective Date</span><strong>{formatCalendarDate(joiningDate)}</strong></div>
                  </div>

                  <div className="workspace-prose">
                    <h3>Non-Disclosure &amp; Confidentiality Agreement (NDA)</h3>
                    <p>
                      This Confidentiality Agreement binds <strong>{employeeName}</strong> (Employee ID:{' '}
                      <strong>{employeeId}</strong>, &ldquo;Employee&rdquo;) in favor of <strong>AROWIN</strong>{' '}
                      (&ldquo;Company&rdquo;) throughout active service and following separation.
                    </p>
                    <ol>
                      <li>
                        <strong>Definition of Confidential Information:</strong> Includes all customer names, phone
                        numbers, Customer IDs, Arowin Global registration records, lead databases, sales figures,
                        internal USDT incentive tables, payroll/KYC data, official presentations (PPT), scripts, and
                        operational workflows accessed on the portal.
                      </li>
                      <li>
                        <strong>Strict Non-Disclosure &amp; Non-Export:</strong> Employee shall not copy, screenshot,
                        download for personal use, publish, sell, or disclose any Confidential Information to external
                        competitors, unauthorized colleagues, or public channels.
                      </li>
                      <li>
                        <strong>Permitted Operational Use:</strong> Confidential Information may be used solely to
                        perform authorized Telecaller duties inside approved Company systems.
                      </li>
                      <li>
                        <strong>Return of Materials &amp; Survival:</strong> Upon resignation, termination, or role
                        transition, all Company materials and access credentials cease immediately. Confidentiality
                        obligations survive termination of employment indefinitely with respect to customer and
                        proprietary business data.
                      </li>
                    </ol>
                  </div>
                </div>
              )}
              </div>
            )}
          </article>
        </div>
      )}
    </section>
  )
}
