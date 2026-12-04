import { useEffect, useMemo, useState } from 'react'
import { Eye, EyeOff, Lock, LogIn, User } from 'lucide-react'
import ucbEscudoLogo from '../../../assets/branding/ucb-san-pablo-escudo.png'
import { getLoginCaptchaConfig } from '../services/authService'
import RecaptchaCheckbox from '../components/RecaptchaCheckbox'
import RegisterForm from '../components/RegisterForm'
import AuthField from '../components/AuthField'
import './LoginView.css'

const MIN_USERNAME_LENGTH = 3
const MIN_PASSWORD_LENGTH = 12
const MAX_PASSWORD_LENGTH = 128

function LoginView({ onLogin, onRegister }) {
  const [activeMode, setActiveMode] = useState('credentials')
  const [credentialsError, setCredentialsError] = useState('')
  const [credentialsSubmitting, setCredentialsSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [touched, setTouched] = useState({ username: false, password: false })
  const [credentials, setCredentials] = useState({ username: '', password: '' })
  const [captchaConfig, setCaptchaConfig] = useState(null)
  const [captchaConfigError, setCaptchaConfigError] = useState('')
  const [captchaConfigLoading, setCaptchaConfigLoading] = useState(true)
  const [captchaConfigRetry, setCaptchaConfigRetry] = useState(0)
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaResetKey, setCaptchaResetKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    getLoginCaptchaConfig().then((config) => { if (!cancelled) setCaptchaConfig(config) })
      .catch((err) => { if (!cancelled) setCaptchaConfigError(err.message) })
      .finally(() => { if (!cancelled) setCaptchaConfigLoading(false) })
    return () => { cancelled = true }
  }, [captchaConfigRetry])

  const credentialsTabEnabled = useMemo(() => typeof onLogin === 'function', [onLogin])
  const usernameValid = credentials.username.trim().length >= MIN_USERNAME_LENGTH
  const passwordValid = credentials.password.length >= MIN_PASSWORD_LENGTH
    && credentials.password.length <= MAX_PASSWORD_LENGTH
    && /[A-Z]/.test(credentials.password)
    && /[a-z]/.test(credentials.password)
    && /\d/.test(credentials.password)
    && /[^A-Za-z0-9]/.test(credentials.password)
  const formValid = usernameValid && passwordValid
  const captchaRequired = Boolean(captchaConfig?.enabled)
  const captchaBlocked = captchaConfigLoading || Boolean(captchaConfigError) || !captchaConfig
    || (captchaRequired && (!captchaConfig.configured || !captchaConfig.site_key || !captchaToken))

  const fieldState = (isTouched, isValid) => (isTouched ? (isValid ? 'is-valid' : 'is-invalid') : '')

  const getUsernameHint = () => {
    if (!touched.username || credentials.username.trim() === '') return null
    if (!usernameValid) return { type: 'is-error', text: `Mínimo ${MIN_USERNAME_LENGTH} caracteres` }
    return { type: 'is-ok', text: 'Correcto' }
  }

  const getPasswordHint = () => {
    if (!touched.password || credentials.password === '') return null
    if (!passwordValid) return { type: 'is-error', text: `Usa ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} caracteres, mayúscula, minúscula, número y símbolo` }
    return { type: 'is-ok', text: 'Contraseña válida' }
  }

  const handleCredentialsSubmit = async (event) => {
    event.preventDefault()
    if (!onLogin) return

    setTouched({ username: true, password: true })
    if (!formValid) {
      setCredentialsError('Completa usuario y contraseña correctamente.')
      return
    }

    if (credentialsSubmitting || captchaBlocked) {
      setCredentialsError('Completa la verificación de seguridad para continuar.')
      return
    }

    setCredentialsError('')
    setCredentialsSubmitting(true)
    try {
      const response = await onLogin({
        email: credentials.username.trim(),
        password: credentials.password,
        captcha_token: captchaRequired ? captchaToken : undefined,
      })
      if (!response?.success) {
        setCredentialsError(response?.message || 'No se pudo iniciar sesión con credenciales')
      }
    } finally {
      setCredentialsSubmitting(false)
      if (captchaRequired) { setCaptchaToken(''); setCaptchaResetKey((value) => value + 1) }
    }
  }

  const usernameHint = getUsernameHint()
  const passwordHint = getPasswordHint()

  return (
    <main className="auth-screen">
      <section className="login-shell" role="main" aria-label="Inicio de sesión">
        <aside className="login-intro" aria-label="Resumen de LabConnect">
          <div className="login-intro-brand">
            <img src={ucbEscudoLogo} alt="Escudo UCB San Pablo" />
            <div>
              <span>UCB San Pablo - La Paz</span>
              <strong>LabConnect</strong>
            </div>
          </div>
          <h1>Laboratorios claros, reservas simples.</h1>
          <p>Entra, elige una acción y continúa. La interfaz muestra solo lo necesario para tu rol.</p>
          <div className="login-intro-steps">
            <span>1. Ingresa</span>
            <span>2. Reserva o gestiona</span>
            <span>3. Revisa alertas</span>
          </div>
        </aside>

        <div className="login-card">
          <div className="login-brand">
            <div className="login-brand-logo-wrap">
              <img className="login-brand-logo" src={ucbEscudoLogo} alt="Escudo UCB San Pablo" />
            </div>
            <div className="login-brand-text">
              <span className="login-brand-kicker">Acceso institucional</span>
              <h2>{activeMode === 'register' ? 'Crear cuenta' : 'Iniciar sesión'}</h2>
            </div>
          </div>

          <p className="login-subtitle">
            {activeMode === 'register'
              ? 'Regístrate con tu correo institucional. Entrarás al sistema como invitado.'
              : 'Ingresa con tus credenciales registradas.'}
          </p>

          <div className="login-mode-tabs" role="tablist" aria-label="Tipos de acceso">
            <button
              type="button"
              className={`login-mode-tab ${activeMode === 'register' ? 'is-active' : ''}`}
              onClick={() => setActiveMode('register')}
              role="tab"
              aria-selected={activeMode === 'register'}
            >
              Registrarse
            </button>
            <button
              type="button"
              className={`login-mode-tab ${activeMode === 'credentials' ? 'is-active' : ''}`}
              onClick={() => setActiveMode('credentials')}
              role="tab"
              aria-selected={activeMode === 'credentials'}
              disabled={!credentialsTabEnabled}
            >
              Credenciales
            </button>
          </div>

          {activeMode === 'register' ? (
            <RegisterForm onRegister={onRegister} onGoToLogin={() => setActiveMode('credentials')} />
          ) : (
            <form className="register-form login-credentials" onSubmit={handleCredentialsSubmit} noValidate>
              <AuthField
                id="login-username"
                label="Usuario o correo"
                icon={User}
                state={fieldState(touched.username, usernameValid)}
                hint={usernameHint}
              >
                <input
                  id="login-username"
                  name="username"
                  type="text"
                  value={credentials.username}
                  onChange={(event) => setCredentials((previous) => ({ ...previous, username: event.target.value }))}
                  onBlur={() => setTouched((previous) => ({ ...previous, username: true }))}
                  placeholder="tu.usuario@ucb.edu.bo"
                  autoComplete="username"
                  minLength={MIN_USERNAME_LENGTH}
                  aria-invalid={touched.username && !usernameValid}
                />
              </AuthField>

              <AuthField
                id="login-password"
                label="Contraseña"
                icon={Lock}
                state={fieldState(touched.password, passwordValid)}
                hint={passwordHint}
              >
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  value={credentials.password}
                  onChange={(event) => setCredentials((previous) => ({ ...previous, password: event.target.value }))}
                  onBlur={() => setTouched((previous) => ({ ...previous, password: true }))}
                  placeholder={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres`}
                  autoComplete="current-password"
                  minLength={MIN_PASSWORD_LENGTH}
                  maxLength={MAX_PASSWORD_LENGTH}
                  aria-invalid={touched.password && !passwordValid}
                />
                <button
                  type="button"
                  className="auth-toggle"
                  onClick={() => setShowPassword((previous) => !previous)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </AuthField>

              {captchaConfigLoading ? <p className="login-captcha-hint" role="status">Cargando protección de acceso…</p> : captchaConfigError ? <div className="login-captcha-error"><p role="alert">{captchaConfigError}</p><button type="button" onClick={() => { setCaptchaConfigLoading(true); setCaptchaConfigError(''); setCaptchaConfigRetry((value) => value + 1) }}>Volver a intentar</button></div> : captchaRequired ? (
                captchaConfig.configured && captchaConfig.site_key ? <RecaptchaCheckbox key={`${captchaConfig.site_key}:${captchaResetKey}`} siteKey={captchaConfig.site_key} onChange={setCaptchaToken} /> : <p className="auth-error" role="alert">El acceso con credenciales está temporalmente no disponible. La verificación de seguridad requiere configuración.</p>
              ) : null}

              <button
                type="submit"
                className="auth-submit"
                disabled={credentialsSubmitting || captchaBlocked || (touched.username && touched.password && !formValid)}
                aria-busy={credentialsSubmitting}
              >
                <LogIn size={18} aria-hidden="true" />
                {credentialsSubmitting ? 'Ingresando...' : 'Ingresar'}
              </button>

              {credentialsError ? <p className="auth-error" role="alert">{credentialsError}</p> : null}
            </form>
          )}

          <p className="login-footer-note">
            Sistema de Gestión de Laboratorios - UCB San Pablo La Paz
          </p>
        </div>
      </section>
    </main>
  )
}

export default LoginView
