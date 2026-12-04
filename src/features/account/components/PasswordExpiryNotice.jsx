import { useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'

import { daysUntilPasswordExpiry } from '../lib/passwordExpiry'

const WARNING_DAYS = 15

function PasswordExpiryNotice({ user, onGoToAccount }) {
  const [dismissed, setDismissed] = useState(false)
  if (dismissed || !user || user.must_change_password) return null
  const days = daysUntilPasswordExpiry(user.password_expires_at)
  if (days === null || days > WARNING_DAYS) return null

  const message = days <= 0
    ? 'Tu contraseña venció. Debes cambiarla para continuar.'
    : `Tu contraseña vence en ${days} ${days === 1 ? 'día' : 'días'}.`

  return (
    <div className="password-expiry-notice" role="status">
      <AlertTriangle size={18} aria-hidden="true" />
      <span>{message}</span>
      <button type="button" onClick={() => onGoToAccount?.()}>Cambiar contraseña</button>
      <button type="button" className="password-expiry-close" aria-label="Cerrar aviso" onClick={() => setDismissed(true)}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  )
}

export default PasswordExpiryNotice
