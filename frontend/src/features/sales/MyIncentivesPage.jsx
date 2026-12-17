import { useEffect, useState } from 'react'
import { apiRequest } from '../../api'
import formatDateTime from '../../utils/formatDateTime'
import { formatUsdt } from '../../utils/formatters'

function displayDate(value) {
  return formatDateTime(value, undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }, { assumedOffset: '+05:30' })
}

export default function MyIncentivesPage() {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let active = true
    apiRequest('/sales/incentives/me')
      .then((response) => {
        if (active) setResult(response.result)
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
  }, [])

  const incentiveCount = result?.incentives.length || 0

  return (
    <section className="unlock-sales-page my-incentives-page">
      <header className="unlock-sales-page-heading">
        <div>
          <h1>My Incentives</h1>
        </div>
        <div className="my-incentives-total-row">
          <span>Total incentives</span>
          <strong>{isLoading ? 'Loading…' : formatUsdt(result?.totalEarned || '0')}</strong>
        </div>
      </header>

      {error && <p className="dashboard-data-error" role="alert">{error}</p>}

      <section className="unlock-sales-panel" aria-label="Approved incentives">
        <div className="unlock-sales-panel-heading">
          <div className="unlock-sales-panel-title">
            <span className="unlock-sales-panel-icon" aria-hidden="true">+</span>
            <span><h2>Approved Incentives</h2></span>
          </div>
          <span className="unlock-sales-record-count">
            {isLoading ? 'Loading…' : `${incentiveCount} ${incentiveCount === 1 ? 'record' : 'records'}`}
          </span>
        </div>
        <div className="unlock-sales-table-wrap">
          <table className="unlock-sales-table">
            <thead>
              <tr><th>Approved Date</th><th>Customer Reference</th><th>Package</th><th>Incentive Earned</th></tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan="4"><div className="unlock-sales-empty"><strong>Loading incentives…</strong></div></td></tr>
              ) : error ? (
                <tr><td colSpan="4"><div className="unlock-sales-empty"><strong>Incentives could not be loaded.</strong></div></td></tr>
              ) : result?.incentives.length ? (
                result.incentives.map((item) => (
                  <tr key={item.saleId}>
                    <td data-label="Approved Date">{displayDate(item.approvedAt?.slice(0, 10))}</td>
                    <td data-label="Customer Reference">{item.customerReference}</td>
                    <td data-label="Package">{formatUsdt(item.packageAmount)}</td>
                    <td data-label="Incentive Earned">{formatUsdt(item.incentiveAmount)}</td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan="4"><div className="unlock-sales-empty"><strong>No approved incentives yet</strong><p>Approved package sales will appear here.</p></div></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  )
}
