import Icon from './Icon'

function CoreActionCard({ item, className = '' }) {
  return (
    <button
      type="button"
      className={`staff-core-card tone-${item.tone}${className ? ` ${className}` : ''}`}
      onClick={item.onClick}
      aria-label={`Open ${item.title}`}
    >
      <span className="staff-core-card-icon">
        <Icon name={item.icon} size={22} />
      </span>
      <span className="staff-core-card-copy">
        <span className="staff-core-card-title-row">
          <strong>{item.title}</strong>
          {item.badge && <span className="staff-core-card-badge">{item.badge}</span>}
        </span>
        <small>{item.description}</small>
      </span>
      <span className="staff-core-card-arrow">
        <Icon name="arrow" size={16} />
      </span>
    </button>
  )
}

export default function StaffCoreActionsSection({
  eyebrow = 'Essential Operations',
  title = 'KYC, Attendance & Daily Activities',
  topContent = null,
  kyc,
  attendance,
  dailyActivities,
}) {
  return (
    <section className="staff-core-section" aria-label={title}>
      <header className="staff-core-heading">
        <div>
          <span className="mini-label">{eyebrow}</span>
          <h2>{title}</h2>
        </div>
      </header>
      {topContent}
      <div className="staff-core-top-grid">
        <CoreActionCard item={{ ...kyc, icon: kyc.icon || 'shield', tone: kyc.tone || 'kyc' }} />
        <CoreActionCard item={{ ...attendance, icon: attendance.icon || 'calendar', tone: attendance.tone || 'attendance' }} />
      </div>
      <div className="staff-core-bottom-row">
        <CoreActionCard
          className="is-daily-activities"
          item={{ ...dailyActivities, icon: dailyActivities.icon || 'file', tone: dailyActivities.tone || 'activities' }}
        />
      </div>
    </section>
  )
}
