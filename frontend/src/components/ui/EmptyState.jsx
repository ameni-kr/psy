export function EmptyState({ icon: Icon, title, children, action, tone = 'neutral' }) {
  return (
    <div className={`empty empty--${tone}`}>
      {Icon ? (
        <span className="empty__icon" aria-hidden>
          <Icon size={22} strokeWidth={1.5} />
        </span>
      ) : null}
      <h3 className="empty__title">{title}</h3>
      {children ? <p className="empty__text">{children}</p> : null}
      {action ? <div className="empty__action">{action}</div> : null}
    </div>
  )
}
