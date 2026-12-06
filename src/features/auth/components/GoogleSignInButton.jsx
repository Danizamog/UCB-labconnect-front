import { useEffect, useRef, useState } from 'react'
import { getInstitutionalSSOConfig } from '../services/authService'
import './GoogleSignInButton.css'

const GOOGLE_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'
const GOOGLE_PROVIDERS = new Set(['google_oidc', 'google'])

function loadGoogleScript() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve(window.google)
      return
    }

    const existingScript = document.querySelector(`script[src="${GOOGLE_SCRIPT_SRC}"]`)
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(window.google), { once: true })
      existingScript.addEventListener('error', () => reject(new Error('No se pudo cargar Google')), { once: true })
      return
    }

    const script = document.createElement('script')
    script.src = GOOGLE_SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve(window.google)
    script.onerror = () => reject(new Error('No se pudo cargar Google'))
    document.head.appendChild(script)
  })
}

// Google solo verifica la identidad: sirve para crear la cuenta o recuperar la contraseña,
// nunca para entrar al sistema. `onCredential` recibe el token de Google y devuelve { success, message }.
function GoogleSignInButton({ onCredential, helper }) {
  const [config, setConfig] = useState(null)
  const [configLoading, setConfigLoading] = useState(true)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const hostRef = useRef(null)
  const onCredentialRef = useRef(onCredential)
  const initializedClientIdRef = useRef('')

  useEffect(() => { onCredentialRef.current = onCredential }, [onCredential])

  useEffect(() => {
    let mounted = true
    getInstitutionalSSOConfig().then((response) => {
      if (!mounted) return
      if (!response?.success) setError(response?.message || 'No se pudo cargar el acceso con Google')
      setConfig(response?.success ? response.config || { enabled: false } : { enabled: false })
      setConfigLoading(false)
    })
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    if (!config?.enabled || !GOOGLE_PROVIDERS.has(config.provider) || !config.client_id || !hostRef.current) return undefined
    let cancelled = false

    loadGoogleScript()
      .then(() => {
        if (cancelled || !window.google?.accounts?.id || !hostRef.current) return

        if (initializedClientIdRef.current !== config.client_id) {
          window.google.accounts.id.initialize({
            client_id: config.client_id,
            callback: async (response) => {
              if (!response?.credential) {
                setError('Google no devolvió una credencial válida')
                return
              }
              setError('')
              const result = await onCredentialRef.current?.(response.credential)
              if (result && !result.success) setError(result.message || 'No se pudo verificar tu cuenta con Google')
            },
            auto_select: false,
            cancel_on_tap_outside: true,
          })
          initializedClientIdRef.current = config.client_id
        }

        hostRef.current.innerHTML = ''
        window.google.accounts.id.renderButton(hostRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text: 'continue_with',
          width: hostRef.current.offsetWidth || 320,
        })
        setReady(true)
      })
      .catch(() => { if (!cancelled) setError('No se pudo cargar el acceso con Google') })

    return () => {
      cancelled = true
      if (window.google?.accounts?.id) window.google.accounts.id.cancel()
    }
  }, [config])

  if (!configLoading && !config?.enabled && !error) return null

  return (
    <div className="google-signin">
      {configLoading || (config?.enabled && !ready && !error) ? (
        <div className="google-signin-loading" role="status" aria-label="Cargando Google">
          <span /><span /><span />
        </div>
      ) : null}
      <div ref={hostRef} className="google-signin-host" />
      {helper ? <p className="google-signin-helper">{helper}</p> : null}
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
    </div>
  )
}

export default GoogleSignInButton
