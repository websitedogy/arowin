import { useEffect, useMemo, useState } from 'react'
import { apiRequest } from '../../api'
import EmployeeList from './EmployeeList'
import { isManagedEmployee } from './employeeData'
import Icon from '../dashboard/components/Icon'

const EMPTY_PASSWORD_FORM = { newPassword: '', confirmPassword: '' }
const PAGE_SIZE = 10

const filters = {
  all: {
    title: 'All Employees',
    matches: isManagedEmployee,
  },
  'team-leaders': {
    title: 'Team Leaders',
    matches: (employee) => employee.role === 'Team Leader',
  },
  telecallers: {
    title: 'Telecallers',
    matches: (employee) => employee.role === 'Telecaller',
  },
  'sub-editors': {
    title: 'Sub Editors',
    matches: (employee) => employee.role === 'Sub Editor',
  },
  active: {
    title: 'Active Staff',
    matches: (employee) => isManagedEmployee(employee) && employee.status === 'Active',
  },
  bin: {
    title: 'Bin',
    matches: () => true,
  },
}

export default function EmployeeDirectoryPage({
  filter,
  employees,
  isLoading,
  onNavigate,
  onEmployeeDeleted,
  onEmployeeRestored,
}) {
  const selectedFilter = filters[filter] || filters.all
  const isBinView = filter === 'bin'
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [passwordForm, setPasswordForm] = useState(EMPTY_PASSWORD_FORM)
  const [passwordError, setPasswordError] = useState('')
  const [passwordReset, setPasswordReset] = useState(false)
  const [isResettingPassword, setIsResettingPassword] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [binEmployees, setBinEmployees] = useState([])
  const [binLoaded, setBinLoaded] = useState(false)
  const [binError, setBinError] = useState('')
  const [restoringId, setRestoringId] = useState(null)
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState(null)
  const [secretKey, setSecretKey] = useState('')
  const [permanentDeleteError, setPermanentDeleteError] = useState('')
  const [isPermanentlyDeleting, setIsPermanentlyDeleting] = useState(false)
  const [pagesByFilter, setPagesByFilter] = useState({})

  useEffect(() => {
    if (!isBinView) return undefined
    let active = true

    apiRequest('/employees/bin')
      .then((result) => {
        if (!active) return
        setBinEmployees(result.employees)
        setBinError('')
        setBinLoaded(true)
      })
      .catch((requestError) => {
        if (!active) return
        setBinError(requestError.message)
        setBinLoaded(true)
      })

    return () => {
      active = false
    }
  }, [isBinView])

  const filteredEmployees = useMemo(
    () => (isBinView ? binEmployees : employees.filter(selectedFilter.matches)),
    [isBinView, binEmployees, employees, selectedFilter],
  )

  const pageCount = Math.max(1, Math.ceil(filteredEmployees.length / PAGE_SIZE))
  const currentPage = Math.min(pagesByFilter[filter] ?? 1, pageCount)
  const paginatedEmployees = useMemo(
    () => filteredEmployees.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filteredEmployees, currentPage],
  )
  const rangeStart = filteredEmployees.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0
  const rangeEnd = Math.min(filteredEmployees.length, currentPage * PAGE_SIZE)
  const setPage = (nextPage) => setPagesByFilter((current) => ({ ...current, [filter]: nextPage }))

  const openPasswordReset = (employee) => {
    setSelectedEmployee(employee)
    setPasswordForm(EMPTY_PASSWORD_FORM)
    setPasswordError('')
    setPasswordReset(false)
  }

  const closePasswordReset = () => {
    if (isResettingPassword) return
    setSelectedEmployee(null)
    setPasswordForm(EMPTY_PASSWORD_FORM)
    setPasswordError('')
    setPasswordReset(false)
  }

  const openDeleteEmployee = (employee) => {
    setDeleteTarget(employee)
    setDeleteError('')
  }

  const closeDeleteEmployee = () => {
    if (isDeleting) return
    setDeleteTarget(null)
    setDeleteError('')
  }

  const handleDeleteEmployee = async () => {
    if (!deleteTarget) return
    setDeleteError('')
    setIsDeleting(true)
    try {
      const result = await apiRequest(`/employees/${deleteTarget.id}`, {
        method: 'DELETE',
      })
      onEmployeeDeleted?.(deleteTarget.id)
      if (result.employee) {
        setBinEmployees((current) => [
          result.employee,
          ...current.filter((item) => item.id !== result.employee.id),
        ])
      }
      setDeleteTarget(null)
    } catch (requestError) {
      setDeleteError(requestError.message)
    } finally {
      setIsDeleting(false)
    }
  }

  const handleRestoreEmployee = async (employee) => {
    setBinError('')
    setRestoringId(employee.id)
    try {
      const result = await apiRequest(`/employees/${employee.id}/restore`, {
        method: 'POST',
      })
      setBinEmployees((current) => current.filter((item) => item.id !== employee.id))
      if (result.employee) {
        onEmployeeRestored?.(result.employee)
      }
    } catch (requestError) {
      setBinError(requestError.message)
    } finally {
      setRestoringId(null)
    }
  }

  const openPermanentDelete = (employee) => {
    setPermanentDeleteTarget(employee)
    setSecretKey('')
    setPermanentDeleteError('')
  }

  const closePermanentDelete = () => {
    if (isPermanentlyDeleting) return
    setPermanentDeleteTarget(null)
    setSecretKey('')
    setPermanentDeleteError('')
  }

  const handlePermanentDelete = async (event) => {
    event.preventDefault()
    if (!permanentDeleteTarget) return
    setPermanentDeleteError('')
    setIsPermanentlyDeleting(true)
    try {
      await apiRequest(`/employees/${permanentDeleteTarget.id}/permanent`, {
        method: 'DELETE',
        body: { secretKey },
      })
      setBinEmployees((current) => current.filter((item) => item.id !== permanentDeleteTarget.id))
      setPermanentDeleteTarget(null)
      setSecretKey('')
    } catch (requestError) {
      setPermanentDeleteError(requestError.message)
    } finally {
      setIsPermanentlyDeleting(false)
    }
  }

  const handlePasswordReset = async (event) => {
    event.preventDefault()
    setPasswordError('')
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError('The new passwords do not match.')
      return
    }

    setIsResettingPassword(true)
    try {
      await apiRequest(`/employees/${selectedEmployee.id}/password/reset`, {
        method: 'POST',
        body: passwordForm,
      })
      setPasswordForm(EMPTY_PASSWORD_FORM)
      setPasswordReset(true)
    } catch (requestError) {
      setPasswordError(requestError.message)
    } finally {
      setIsResettingPassword(false)
    }
  }

  return (
      <>
        <section className="employee-directory-content">
        <nav className="employee-directory-filters" aria-label="Employee category">
          {Object.entries(filters).map(([key, item]) => (
            <button
              type="button"
              key={key}
              className={`employee-filter-button${filter === key ? ' is-selected' : ''}`}
              aria-current={filter === key ? 'page' : undefined}
              onClick={() => onNavigate(key === 'all' ? '/employees/all' : `/employees/${key}`)}
            >
              {item.title}
            </button>
          ))}
        </nav>

        {isBinView && binError && <p className="password-change-error" role="alert">{binError}</p>}

        {(isBinView ? !binLoaded : isLoading) ? (
          <p className="employee-directory-loading" role="status">
            {isBinView ? 'Loading bin…' : 'Loading employees…'}
          </p>
        ) : (
          <div className="employee-directory-results">
            <p className="employee-directory-count">{filteredEmployees.length} employee{filteredEmployees.length === 1 ? '' : 's'}</p>
            <EmployeeList
              employees={paginatedEmployees}
              title={isBinView ? 'Deleted Employees Bin' : 'Employees List'}
              onResetPassword={['team-leaders', 'telecallers'].includes(filter) ? openPasswordReset : undefined}
              onDeleteEmployee={filter === 'all' ? openDeleteEmployee : undefined}
              onRestoreEmployee={isBinView ? handleRestoreEmployee : undefined}
              onPermanentDeleteEmployee={isBinView ? openPermanentDelete : undefined}
              restoringEmployeeId={restoringId}
              emptyMessage={isBinView
                ? 'There are no deleted employees in the bin.'
                : `There are no ${selectedFilter.title.toLowerCase()} to display.`}
              footer={(
                <nav className="emergency-pagination" aria-label="Employees pagination">
                  <span>
                    Showing {rangeStart}–{rangeEnd} of {filteredEmployees.length}
                  </span>
                  <div>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => setPage(Math.max(1, currentPage - 1))}
                      disabled={currentPage <= 1}
                    >
                      Previous
                    </button>
                    <span>Page {currentPage} of {pageCount}</span>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => setPage(Math.min(pageCount, currentPage + 1))}
                      disabled={currentPage >= pageCount}
                    >
                      Next
                    </button>
                  </div>
                </nav>
              )}
            />
          </div>
        )}
        </section>
        {deleteTarget && (
          <div
            className="password-change-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeDeleteEmployee()
            }}
          >
            <section
              className="password-change-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="employee-delete-title"
            >
              <header className="password-change-heading">
                <div>
                  <span>Sub Editor action</span>
                  <h2 id="employee-delete-title">Move {deleteTarget.role} to Bin?</h2>
                </div>
                <button
                  type="button"
                  className="password-change-close"
                  onClick={closeDeleteEmployee}
                  disabled={isDeleting}
                  aria-label="Close delete employee dialog"
                >
                  <Icon name="close" size={17} />
                </button>
              </header>
              <p className="employee-password-reset-target">
                {deleteTarget.fullName} · #{deleteTarget.employeeId}
              </p>
              <p className="employee-delete-copy">
                This employee will be moved to the Bin and signed out from accessing their account. You can restore them or permanently delete them from the Bin.
              </p>
              {deleteError && <p className="password-change-error" role="alert">{deleteError}</p>}
              <div className="employee-delete-actions">
                <button
                  type="button"
                  className="employee-delete-cancel"
                  onClick={closeDeleteEmployee}
                  disabled={isDeleting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="employee-delete-confirm"
                  onClick={handleDeleteEmployee}
                  disabled={isDeleting}
                >
                  {isDeleting ? 'Moving to Bin…' : 'Move to Bin'}
                </button>
              </div>
            </section>
          </div>
        )}
        {permanentDeleteTarget && (
          <div
            className="password-change-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closePermanentDelete()
            }}
          >
            <section
              className="password-change-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="employee-permanent-delete-title"
            >
              <header className="password-change-heading">
                <div>
                  <span>Sub Editor action</span>
                  <h2 id="employee-permanent-delete-title">Permanent Delete {permanentDeleteTarget.role}?</h2>
                </div>
                <button
                  type="button"
                  className="password-change-close"
                  onClick={closePermanentDelete}
                  disabled={isPermanentlyDeleting}
                  aria-label="Close permanent delete dialog"
                >
                  <Icon name="close" size={17} />
                </button>
              </header>
              <p className="employee-password-reset-target">
                {permanentDeleteTarget.fullName} · #{permanentDeleteTarget.employeeId}
              </p>
              <p className="employee-delete-copy">
                This permanently removes this employee and all linked records from the database. Enter the secret key to continue.
              </p>
              {permanentDeleteError && <p className="password-change-error" role="alert">{permanentDeleteError}</p>}
              <form className="password-change-form" onSubmit={handlePermanentDelete}>
                <label>
                  <span>Secret key</span>
                  <input
                    type="password"
                    autoComplete="off"
                    value={secretKey}
                    onChange={(event) => setSecretKey(event.target.value)}
                    placeholder="Enter secret key"
                    required
                    autoFocus
                  />
                </label>
                <div className="employee-delete-actions">
                  <button
                    type="button"
                    className="employee-delete-cancel"
                    onClick={closePermanentDelete}
                    disabled={isPermanentlyDeleting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="employee-delete-confirm"
                    disabled={isPermanentlyDeleting}
                  >
                    {isPermanentlyDeleting ? 'Deleting…' : 'Permanent Delete'}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {selectedEmployee && (
          <div
            className="password-change-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closePasswordReset()
            }}
          >
            <section
              className="password-change-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="employee-password-reset-title"
            >
              <header className="password-change-heading">
                <div>
                  <span>Sub Editor action</span>
                  <h2 id="employee-password-reset-title">Reset {selectedEmployee.role} Password</h2>
                </div>
                <button
                  type="button"
                  className="password-change-close"
                  onClick={closePasswordReset}
                  disabled={isResettingPassword}
                  aria-label="Close password reset dialog"
                >
                  <Icon name="close" size={17} />
                </button>
              </header>
              <p className="employee-password-reset-target">
                {selectedEmployee.fullName} · #{selectedEmployee.employeeId}
              </p>
              {passwordError && <p className="password-change-error" role="alert">{passwordError}</p>}
              {passwordReset ? (
                <div className="password-change-success">
                  <p role="status">
                    Password reset successfully. Share the new password with the {selectedEmployee.role} securely.
                  </p>
                  <button type="button" className="password-change-submit" onClick={closePasswordReset}>Done</button>
                </div>
              ) : (
                <form className="password-change-form" onSubmit={handlePasswordReset}>
                  <label>
                    <span>New password</span>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={passwordForm.newPassword}
                      onChange={(event) => setPasswordForm({ ...passwordForm, newPassword: event.target.value })}
                      minLength={8}
                      maxLength={72}
                      required
                      autoFocus
                    />
                  </label>
                  <label>
                    <span>Confirm new password</span>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={passwordForm.confirmPassword}
                      onChange={(event) => setPasswordForm({ ...passwordForm, confirmPassword: event.target.value })}
                      minLength={8}
                      maxLength={72}
                      required
                    />
                  </label>
                  <small className="password-change-hint">At least 8 characters. The current password is not required.</small>
                  <button type="submit" className="password-change-submit" disabled={isResettingPassword}>
                    {isResettingPassword ? 'Resetting…' : 'Set new password'}
                  </button>
                </form>
              )}
            </section>
          </div>
        )}
      </>
  )
}
