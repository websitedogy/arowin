import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest } from '../../api'
import formatDateTime from '../../utils/formatDateTime'
import { formatUsdt } from '../../utils/formatters'
import Icon from '../dashboard/components/Icon'
import VerifiedSaleSubmissionModal from './VerifiedSaleSubmissionModal'

const STATUS_TABS = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
]

const EMERGENCY_SALE_OPTIONS = [
  { key: 'business_package', label: 'Business Package' },
  { key: 'coins_buy', label: 'Coins Buy' },
]

function displayDate(value) {
  return formatDateTime(value, undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }, { assumedOffset: '+05:30' })
}

export default function EmergencySalesPage({ user, onOverviewChange }) {
  const [assignments, setAssignments] = useState([])
  const [overview, setOverview] = useState(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('pending')
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState('')
  const menuRef = useRef(null)

  const applyEmergencyPayload = useCallback((result) => {
    setAssignments(result.assignments)
    setOverview(result.overview)
    onOverviewChange?.(result.overview)
    setError('')
  }, [onOverviewChange])

  const loadEmergencySales = useCallback(async () => {
    try {
      const result = await apiRequest('/sales/emergency/me')
      applyEmergencyPayload(result)
      return result
    } catch (requestError) {
      setError(requestError.message)
      throw requestError
    }
  }, [applyEmergencyPayload])

  useEffect(() => {
    let active = true
    const fetchInitial = () => {
      apiRequest('/sales/emergency/me')
        .then((result) => {
          if (active) applyEmergencyPayload(result)
        })
        .catch((requestError) => {
          if (active) setError(requestError.message)
        })
        .finally(() => {
          if (active) setIsLoading(false)
        })
    }

    fetchInitial()
    const refreshTimer = window.setInterval(fetchInitial, 30000)

    return () => {
      active = false
      window.clearInterval(refreshTimer)
    }
  }, [applyEmergencyPayload])

  useEffect(() => {
    if (!isMenuOpen) return undefined
    const handleOutsideClick = (event) => {
      if (!menuRef.current?.contains(event.target)) {
        setIsMenuOpen(false)
      }
    }
    const handleEscape = (event) => {
      if (event.key === 'Escape') setIsMenuOpen(false)
    }
    document.addEventListener('pointerdown', handleOutsideClick)
    window.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick)
      window.removeEventListener('keydown', handleEscape)
    }
  }, [isMenuOpen])

  const currentAssignment = assignments.find((assignment) => assignment.status === 'active')
    || assignments.reduce((mostRecent, assignment) => (
      !mostRecent || assignment.assignedAt > mostRecent.assignedAt ? assignment : mostRecent
    ), null)
  const emergencyAssignment = overview?.emergencyAssignment
  const approvedEmergencyAmount = Number(overview?.approvedEmergencySalesAmount || 0)
  const emergencyTargetAmount = Number(emergencyAssignment?.packageAmount || currentAssignment?.packageAmount || 0)
  const emergencyProgressPercent = emergencyTargetAmount > 0
    ? Math.min(100, (approvedEmergencyAmount / emergencyTargetAmount) * 100)
    : 0

  const tabCounts = {
    pending: overview?.pendingSales?.count ?? 0,
    approved: overview?.approvedSales?.count ?? 0,
    rejected: overview?.rejectedSales?.count ?? 0,
  }

  const filteredSales = (overview?.emergencySales || []).filter((sale) => sale.status === activeTab)

  return (
    <section className="sub-editor-feature-page emergency-sales-employee-page">
      <header className="emergency-sales-page-heading">
        <div>
          <span className="mini-label">{user?.role === 'team_leader' ? 'Team Leader' : 'Telecaller'} Workspace</span>
          <h1>Emergency Sales</h1>
        </div>
        <div className="emergency-sales-dropdown-wrap" ref={menuRef}>
          <button
            type="button"
            className="emergency-sales-done-button"
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            <span>Emergency Sales</span>
            <Icon name="down" size={15} />
          </button>
          {isMenuOpen && (
            <div className="emergency-sales-dropdown-menu" role="menu" aria-label="Emergency sales options">
              {EMERGENCY_SALE_OPTIONS.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false)
                    setSelectedCategory(option.label)
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {error && <p className="dashboard-data-error" role="alert">Emergency sales could not be loaded: {error}</p>}

      <article className="emergency-target-banner" aria-label="Emergency Sales Target">
        <div className="emergency-target-banner-top">
          <div className="emergency-target-copy">
            <span className="emergency-target-label">Emergency Sales Target</span>
            <strong className="emergency-target-amount">
              {isLoading
                ? 'Loading…'
                : currentAssignment || emergencyAssignment
                  ? formatUsdt(emergencyTargetAmount)
                  : 'Not assigned'}
            </strong>
          </div>
          <small className="emergency-target-expiry-pill">
            {currentAssignment || emergencyAssignment
              ? `Expiry: ${displayDate((emergencyAssignment || currentAssignment).expiresAt)}`
              : 'No expiry'}
          </small>
        </div>

        {(emergencyAssignment || currentAssignment) ? (
          <>
            <div
              className="emergency-sales-progress-track"
              role="progressbar"
              aria-label="Approved emergency sales progress"
              aria-valuemin={0}
              aria-valuemax={emergencyTargetAmount}
              aria-valuenow={Math.min(approvedEmergencyAmount, emergencyTargetAmount)}
            >
              <span style={{ width: `${emergencyProgressPercent}%` }} />
            </div>
            <div className="emergency-target-meta">
              <span>{formatUsdt(approvedEmergencyAmount)} approved</span>
              <span>
                {overview?.unlockSalesUnlocked
                  ? 'Target completed'
                  : `${formatUsdt(overview?.remainingEmergencySalesAmount ?? emergencyTargetAmount)} remaining`}
              </span>
            </div>
          </>
        ) : !isLoading && (
          <p className="emergency-target-empty-note">
            No emergency target assigned yet.
          </p>
        )}
      </article>

      <div className="emergency-status-tabs" role="tablist" aria-label="Emergency sales status filter">
        {STATUS_TABS.map((tab) => {
          const isSelected = activeTab === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`emergency-status-tab tone-${tab.key}${isSelected ? ' is-active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              <span className="emergency-status-tab-label">{tab.label}</span>
              <strong className="emergency-status-tab-count">{tabCounts[tab.key]}</strong>
            </button>
          )
        })}
      </div>

      <article className="dashboard-panel emergency-assignment-panel emergency-submission-history">
        <div className="panel-title">
          <h2>{STATUS_TABS.find((tab) => tab.key === activeTab)?.label} Sales</h2>
          <span className="unlock-sales-record-count">
            {isLoading ? 'Loading…' : `${filteredSales.length} records`}
          </span>
        </div>
        <div className="employee-table-wrap">
          <table className="employee-table emergency-assignment-table">
            <thead>
              <tr>
                <th>Submitted</th>
                <th>Customer ID</th>
                <th>Package</th>
                <th>Status</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan="5" className="sub-editor-feature-empty">Loading emergency sales…</td></tr>
              ) : error ? (
                <tr><td colSpan="5" className="sub-editor-feature-empty">Emergency sales are unavailable.</td></tr>
              ) : filteredSales.length ? filteredSales.map((sale) => (
                <tr key={sale.id}>
                  <td>{displayDate(sale.createdAt)}</td>
                  <td>{sale.customerReference}</td>
                  <td>{formatUsdt(sale.packageAmount)}</td>
                  <td><span className={`sales-status-badge is-${sale.status}`}>{sale.status}</span></td>
                  <td>{sale.rejectionReason || (sale.status === 'pending' ? 'Awaiting Sub Editor review' : '—')}</td>
                </tr>
              )) : (
                <tr>
                  <td colSpan="5" className="sub-editor-feature-empty">
                    No {activeTab} emergency sales yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </article>

      {selectedCategory && (
        <VerifiedSaleSubmissionModal
          user={user}
          mode="emergency"
          saleCategory={selectedCategory}
          onClose={() => setSelectedCategory('')}
          onSubmitted={() => loadEmergencySales().catch(() => {})}
        />
      )}
    </section>
  )
}
