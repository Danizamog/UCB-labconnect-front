export default function AuthField({ id, label, icon: Icon, state = '', hint, children }) {
  return (
    <div className={`auth-field ${state}`}>
      <label htmlFor={id} className="auth-label">{label}</label>
      <div className="auth-input-wrap">
        {Icon ? <Icon className="auth-input-icon" size={18} aria-hidden="true" /> : null}
        {children}
      </div>
      {hint ? <p className={`auth-hint ${hint.type}`}>{hint.text}</p> : null}
    </div>
  )
}
