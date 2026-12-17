import { useEffect, useState } from 'react'
import { apiRequest } from '../../api'
import formatDateTime from '../../utils/formatDateTime'
import Icon from '../dashboard/components/Icon'

const GUEST_TABS = [
  { key: 'all', label: 'List' },
  { key: 'interested', label: 'Interest Persons' },
  { key: 'not_interested', label: 'Not Interested Persons' },
  { key: 'purchased', label: 'Purchased' },
]

const STATUS_OPTIONS = [
  { key: 'list', label: 'List' },
  { key: 'interested', label: 'Interest Person' },
  { key: 'not_interested', label: 'Not Interested' },
  { key: 'purchased', label: 'Purchased' },
]

const initialForm = {
  customerName: '',
  mobileNumber: '',
  stateCode: '',
  district: '',
  email: '',
  address: '',
  dateOfBirth: '',
  gender: '',
  note: '',
  guestStatus: 'interested',
}

function getStatusStorageKey(userId) {
  return `arowin_telecaller_guest_statuses_v1_${userId || 'guest'}`
}

function loadStatusMap(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function saveStatusMap(storageKey, map) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(map))
  } catch {
    // Ignore storage quota errors
  }
}

function displayDate(value) {
  return formatDateTime(value, undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }, { assumedOffset: '+05:30' })
}

export default function LeadsEntryPage({ user }) {
  const statusStorageKey = getStatusStorageKey(user?.id)
  const [leads, setLeads] = useState([])
  const [statusMap, setStatusMap] = useState(() => loadStatusMap(statusStorageKey))
  const [activeTab, setActiveTab] = useState('all')
  const [states, setStates] = useState([])
  const [form, setForm] = useState(initialForm)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [territoryError, setTerritoryError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    apiRequest('/leads')
      .then((response) => {
        if (active) setLeads(Array.isArray(response?.leads) ? response.leads : [])
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    apiRequest('/territories')
      .then((response) => {
        if (active) setStates(Array.isArray(response?.states) ? response.states : [])
      })
      .catch((requestError) => {
        if (active) setTerritoryError(requestError.message)
      })

    return () => {
      active = false
    }
  }, [])

  const getLeadStatus = (lead) => statusMap[lead.id] || 'list'

  const updateLeadStatus = (leadId, nextStatus) => {
    setStatusMap((current) => {
      const updated = { ...current, [leadId]: nextStatus }
      saveStatusMap(statusStorageKey, updated)
      return updated
    })
  }

  const closeModal = () => {
    if (isSubmitting) return
    setIsModalOpen(false)
    setForm(initialForm)
    setError('')
  }

  const submitLead = async (event) => {
    event.preventDefault()
    setIsSubmitting(true)
    setError('')
    setNotice('')
    try {
      const { guestStatus, ...leadPayload } = form
      const response = await apiRequest('/leads', {
        method: 'POST',
        body: leadPayload,
      })
      setLeads((currentLeads) => [response.lead, ...currentLeads])
      if (response.lead?.id) {
        updateLeadStatus(response.lead.id, guestStatus || 'list')
      }
      setIsModalOpen(false)
      setForm(initialForm)
      setNotice('Guest added successfully.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const selectedState = states.find((state) => state.code === form.stateCode)
  const counts = {
    all: leads.length,
    interested: leads.filter((lead) => getLeadStatus(lead) === 'interested').length,
    not_interested: leads.filter((lead) => getLeadStatus(lead) === 'not_interested').length,
    purchased: leads.filter((lead) => getLeadStatus(lead) === 'purchased').length,
  }
  const filteredLeads = activeTab === 'all'
    ? leads
    : leads.filter((lead) => getLeadStatus(lead) === activeTab)

  return (
    <section className="leads-entry-page guest-list-page">
      <header className="leads-entry-heading guest-list-heading">
        <h1>Guest List</h1>
        <button
          type="button"
          className="leads-add-button guest-add-button"
          onClick={() => {
            setNotice('')
            setError('')
            setIsModalOpen(true)
          }}
        >
          <Icon name="plus" size={14} />
          <span>Add Guest</span>
        </button>
      </header>

      {notice && <p className="leads-entry-notice" role="status">{notice}</p>}
      {error && !isModalOpen && <p className="dashboard-data-error" role="alert">{error}</p>}

      <div className="guest-list-tabs" role="tablist" aria-label="Guest list categories">
        {GUEST_TABS.map((tab) => {
          const isSelected = activeTab === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`guest-list-tab tone-${tab.key}${isSelected ? ' is-active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              <span className="guest-list-tab-label">{tab.label}</span>
              <strong className="guest-list-tab-count">{counts[tab.key]}</strong>
            </button>
          )
        })}
      </div>

      {isLoading ? (
        <p className="guest-list-empty" role="status">Loading guests…</p>
      ) : error && !leads.length ? (
        <p className="guest-list-empty" role="alert">Guest list could not be loaded.</p>
      ) : filteredLeads.length ? (
        <div className="guest-list-table-wrap">
          <table className="guest-list-table" aria-label="Guest list">
            <thead>
              <tr>
                <th>Guest Name</th>
                <th>Status</th>
                <th>Call</th>
                <th>Mobile Number</th>
                <th>Lead ID</th>
                <th>State</th>
                <th>District</th>
                <th>Email</th>
                <th>Age</th>
                <th>Gender</th>
                <th>Note</th>
                <th>Added</th>
              </tr>
            </thead>
            <tbody>
              {filteredLeads.map((lead) => {
                const leadStatus = getLeadStatus(lead)
                const cleanPhone = String(lead.mobileNumber || '').replace(/\s+/g, '')
                return (
                  <tr key={lead.id}>
                    <td className="guest-name-cell">{lead.customerName}</td>
                    <td>
                      <select
                        className={`guest-status-select tone-${leadStatus}`}
                        value={leadStatus}
                        aria-label={`Status for ${lead.customerName}`}
                        onChange={(event) => updateLeadStatus(lead.id, event.target.value)}
                      >
                        {STATUS_OPTIONS.map((option) => (
                          <option key={option.key} value={option.key}>{option.label}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {leadStatus === 'interested' && cleanPhone ? (
                        <a
                          href={`tel:${cleanPhone}`}
                          className="guest-call-button"
                          aria-label={`Call ${lead.customerName}`}
                        >
                          <Icon name="phone" size={14} />
                          <span>Call</span>
                        </a>
                      ) : '—'}
                    </td>
                    <td>{lead.mobileNumber}</td>
                    <td>{lead.leadId}</td>
                    <td>{lead.stateName || '—'}</td>
                    <td>{lead.district}</td>
                    <td>{lead.email || '—'}</td>
                    <td>{lead.age ?? '—'}</td>
                    <td>{lead.gender ? `${lead.gender[0].toUpperCase()}${lead.gender.slice(1)}` : '—'}</td>
                    <td>{lead.note || '—'}</td>
                    <td>{displayDate(lead.createdAt)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="guest-list-empty" role="status">
          No guests in this category yet. Select <strong>Add Guest</strong> or update a guest status.
        </p>
      )}

      {isModalOpen && (
        <div className="modal-backdrop leads-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeModal()
        }}>
          <section
            className="assignment-modal leads-entry-modal guest-entry-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="leads-entry-modal-title"
          >
            <header className="assignment-modal-heading">
              <div>
                <span className="mini-label">New guest</span>
                <h2 id="leads-entry-modal-title">Add Guest</h2>
                <p>Enter the guest and location details below.</p>
              </div>
              <button type="button" className="close-btn" aria-label="Close" onClick={closeModal}>×</button>
            </header>

            <form className="leads-entry-form guest-entry-form" onSubmit={submitLead}>
              <label>
                <span>Guest Name</span>
                <input
                  type="text"
                  value={form.customerName}
                  onChange={(event) => setForm({ ...form, customerName: event.target.value })}
                  placeholder="Enter guest name"
                  maxLength={120}
                  autoComplete="name"
                  required
                />
              </label>
              <label>
                <span>Mobile Number</span>
                <input
                  type="tel"
                  value={form.mobileNumber}
                  onChange={(event) => setForm({ ...form, mobileNumber: event.target.value })}
                  placeholder="Enter mobile number"
                  maxLength={25}
                  autoComplete="tel"
                  required
                />
              </label>
              <label>
                <span>Guest Category</span>
                <select
                  value={form.guestStatus}
                  onChange={(event) => setForm({ ...form, guestStatus: event.target.value })}
                  required
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.key} value={option.key}>{option.label}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>State / Union Territory</span>
                <select
                  value={form.stateCode}
                  onChange={(event) => setForm({ ...form, stateCode: event.target.value, district: '' })}
                  required
                >
                  <option value="">Select a state</option>
                  {states.map((state) => <option key={state.code} value={state.code}>{state.name}</option>)}
                </select>
              </label>
              <label>
                <span>District</span>
                <select
                  value={form.district}
                  onChange={(event) => setForm({ ...form, district: event.target.value })}
                  disabled={!selectedState}
                  required
                >
                  <option value="">Select a district</option>
                  {(selectedState?.districts || []).map((district) => <option key={district} value={district}>{district}</option>)}
                </select>
              </label>
              <label>
                <span>Email</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  placeholder="Enter email address"
                  maxLength={180}
                  autoComplete="email"
                  required
                />
              </label>
              <label className="guest-entry-field-wide">
                <span>Address</span>
                <textarea
                  value={form.address}
                  onChange={(event) => setForm({ ...form, address: event.target.value })}
                  placeholder="Enter full address"
                  maxLength={500}
                  rows={2}
                  autoComplete="street-address"
                  required
                />
              </label>
              <label>
                <span>Date of Birth</span>
                <input
                  type="date"
                  value={form.dateOfBirth}
                  onChange={(event) => setForm({ ...form, dateOfBirth: event.target.value })}
                  required
                />
              </label>
              <label>
                <span>Gender</span>
                <select value={form.gender} onChange={(event) => setForm({ ...form, gender: event.target.value })} required>
                  <option value="">Select gender</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </label>
              <label className="guest-entry-field-wide">
                <span>Note <small>(Optional)</small></span>
                <textarea
                  value={form.note}
                  onChange={(event) => setForm({ ...form, note: event.target.value })}
                  placeholder="Optional note about the guest"
                  maxLength={500}
                  rows={2}
                />
              </label>

              <p className="territory-attribution guest-entry-field-wide">
                District data: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
              </p>
              {territoryError && <p className="dashboard-data-error guest-entry-field-wide" role="alert">{territoryError}</p>}
              {error && <p className="dashboard-data-error guest-entry-field-wide" role="alert">{error}</p>}
              <footer className="leads-form-actions guest-entry-field-wide">
                <button type="button" className="leads-cancel-button" onClick={closeModal} disabled={isSubmitting}>Cancel</button>
                <button type="submit" className="leads-add-button guest-submit-button" disabled={isSubmitting || !states.length}>
                  {isSubmitting ? 'Saving…' : 'Save Guest'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </section>
  )
}
