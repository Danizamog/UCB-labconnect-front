import { useState } from 'react'
import { Building2, Check, Circle, Eye, EyeOff, Lock, Mail, User, UserPlus } from 'lucide-react'
import AuthField from './AuthField'

const NAME_MIN = 2
const NAME_MAX = 60
const INSTITUTION_MIN = 2
const INSTITUTION_MAX = 120
const EMAIL_MAX = 254
const PASSWORD_MIN = 12
const PASSWORD_MAX = 128
const INSTITUTIONAL_DOMAIN = '@ucb.edu.bo'
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

const PASSWORD_RULES = [
  { id: 'length', label: `${PASSWORD_MIN}-${PASSWORD_MAX} caracteres`, test: (value) => value.length >= PASSWORD_MIN && value.length <= PASSWORD_MAX },
  { id: 'upper', label: 'Mayúscula', test: (value) => /[A-Z]/.test(value) },
  { id: 'lower', label: 'Minúscula', test: (value) => /[a-z]/.test(value) },
  { id: 'digit', label: 'Número', test: (value) => /\d/.test(value) },
  { id: 'symbol', label: 'Símbolo', test: (value) => /[^A-Za-z0-9]/.test(value) },
]

const STRENGTH_LABELS = ['Muy débil', 'Débil', 'Regular', 'Buena', 'Buena', 'Fuerte']

const INITIAL_FORM = {
  firstName: '',
  lastName: '',
  institution: '',
  email: '',
  password: '',
  passwordConfirm: '',
}

const INITIAL_TOUCHED = {
  firstName: false,
  lastName: false,
  institution: false,
  email: false,
  password: false,
  passwordConfirm: false,
}

function isUniversityEmail(value) {
  return value.trim().toLowerCase().endsWith(INSTITUTIONAL_DOMAIN)
}

function isExternalEmail(value) {
  const email = value.trim().toLowerCase()
  return email.length <= EMAIL_MAX && EMAIL_PATTERN.test(email) && !isUniversityEmail(email)
}

function emailHint(touched, email) {
  if (!touched) return null
  if (isUniversityEmail(email)) {
    return { type: 'is-error', text: `Los correos ${INSTITUTIONAL_DOMAIN} ingresan con la pestaña Google institucional` }
  }
  if (!isExternalEmail(email)) return { type: 'is-error', text: 'Ingresa un correo válido' }
  return { type: 'is-ok', text: 'Correo válido' }
}

function RegisterForm({ onRegister, onGoToLogin }) {
  const [form, setForm] = useState(INITIAL_FORM)
  const [touched, setTouched] = useState(INITIAL_TOUCHED)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false)

  const nameValid = (value) => value.trim().length >= NAME_MIN && value.trim().length <= NAME_MAX
  const institutionValid = form.institution.trim().length >= INSTITUTION_MIN && form.institution.trim().length <= INSTITUTION_MAX
  const passwordRulesPassed = PASSWORD_RULES.map((rule) => rule.test(form.password))
  const passedCount = passwordRulesPassed.filter(Boolean).length
  const passwordValid = passedCount === PASSWORD_RULES.length
  const passwordsMatch = form.password !== '' && form.password === form.passwordConfirm

  const valid = {
    firstName: nameValid(form.firstName),
    lastName: nameValid(form.lastName),
    institution: institutionValid,
    email: isExternalEmail(form.email),
    password: passwordValid,
    passwordConfirm: passwordsMatch,
  }
  const formValid = Object.values(valid).every(Boolean)

  const fieldState = (isTouched, isValid) => (isTouched ? (isValid ? 'is-valid' : 'is-invalid') : '')
  const updateField = (name, value) => setForm((previous) => ({ ...previous, [name]: value }))
  const touchField = (name) => setTouched((previous) => ({ ...previous, [name]: true }))

  const handleSubmit = async (event) => {
    event.preventDefault()
    setTouched({ firstName: true, lastName: true, institution: true, email: true, password: true, passwordConfirm: true })
    if (!formValid) {
      setError('Revisa los campos marcados antes de continuar.')
      return
    }

    setError('')
    setSubmitting(true)
    const result = await onRegister({
      first_name: form.firstName.trim(),
      last_name: form.lastName.trim(),
      institution: form.institution.trim(),
      email: form.email.trim().toLowerCase(),
      password: form.password,
      password_confirm: form.passwordConfirm,
    })
    setSubmitting(false)

    if (!result?.success) {
      setError(result?.message || 'No se pudo completar el registro')
    }
  }

  const strengthIndex = passedCount === 0 ? 0 : Math.min(passedCount, STRENGTH_LABELS.length - 1)
  const strengthTone = passedCount <= 2 ? 'is-weak' : passedCount < PASSWORD_RULES.length ? 'is-medium' : 'is-strong'

  return (
    <form className="register-form" onSubmit={handleSubmit} noValidate>
      <section className="reg-section">
        <h3 className="reg-section-title">Datos personales</h3>
        <div className="reg-grid">
          <AuthField id="register-first-name" label="Nombre completo" icon={User} state={fieldState(touched.firstName, valid.firstName)}>
            <input
              id="register-first-name"
              name="given-name"
              type="text"
              value={form.firstName}
              onChange={(event) => updateField('firstName', event.target.value)}
              onBlur={() => touchField('firstName')}
              autoComplete="given-name"
              maxLength={NAME_MAX}
              placeholder="Ej.: Ana María"
              aria-invalid={touched.firstName && !valid.firstName}
            />
          </AuthField>
          <AuthField id="register-last-name" label="Apellido completo" icon={User} state={fieldState(touched.lastName, valid.lastName)}>
            <input
              id="register-last-name"
              name="family-name"
              type="text"
              value={form.lastName}
              onChange={(event) => updateField('lastName', event.target.value)}
              onBlur={() => touchField('lastName')}
              autoComplete="family-name"
              maxLength={NAME_MAX}
              placeholder="Ej.: Quispe Mamani"
              aria-invalid={touched.lastName && !valid.lastName}
            />
          </AuthField>
        </div>
      </section>

      <section className="reg-section">
        <h3 className="reg-section-title">Institución y correo</h3>
        <AuthField id="register-institution" label="Institución de procedencia" icon={Building2} state={fieldState(touched.institution, valid.institution)}>
          <input
            id="register-institution"
            name="organization"
            type="text"
            value={form.institution}
            onChange={(event) => updateField('institution', event.target.value)}
            onBlur={() => touchField('institution')}
            placeholder="Ej.: Universidad Mayor de San Andrés"
            maxLength={INSTITUTION_MAX}
            aria-invalid={touched.institution && !valid.institution}
          />
        </AuthField>
        <AuthField
          id="register-email"
          label="Tu correo"
          icon={Mail}
          state={fieldState(touched.email, valid.email)}
          hint={emailHint(touched.email, form.email)}
        >
          <input
            id="register-email"
            name="email"
            type="email"
            value={form.email}
            onChange={(event) => updateField('email', event.target.value)}
            onBlur={() => touchField('email')}
            placeholder="tu.correo@gmail.com"
            autoComplete="email"
            maxLength={EMAIL_MAX}
            aria-invalid={touched.email && !valid.email}
          />
        </AuthField>
      </section>

      <section className="reg-section">
        <h3 className="reg-section-title">Seguridad</h3>
        <div className="reg-stack">
          <AuthField id="register-password" label="Contraseña" icon={Lock} state={fieldState(touched.password, valid.password)}>
            <input
              id="register-password"
              name="new-password"
              type={showPassword ? 'text' : 'password'}
              value={form.password}
              onChange={(event) => updateField('password', event.target.value)}
              onBlur={() => touchField('password')}
              autoComplete="new-password"
              maxLength={PASSWORD_MAX}
              aria-invalid={touched.password && !valid.password}
              aria-describedby="register-password-rules"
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

          <div className={`reg-strength ${form.password ? strengthTone : ''}`} aria-live="polite">
            <div className="reg-strength-bars" aria-hidden="true">
              {PASSWORD_RULES.map((rule, index) => (
                <span key={rule.id} className={index < passedCount ? 'is-filled' : ''} />
              ))}
            </div>
            <span className="reg-strength-label">
              {form.password ? STRENGTH_LABELS[strengthIndex] : 'Escribe una contraseña'}
            </span>
          </div>

          <ul id="register-password-rules" className="reg-rules" aria-label="Requisitos de la contraseña">
            {PASSWORD_RULES.map((rule, index) => (
              <li key={rule.id} className={passwordRulesPassed[index] ? 'is-ok' : 'is-pending'}>
                {passwordRulesPassed[index]
                  ? <Check size={14} aria-hidden="true" />
                  : <Circle size={14} aria-hidden="true" />}
                {rule.label}
              </li>
            ))}
          </ul>

          <AuthField
            id="register-password-confirm"
            label="Confirmar contraseña"
            icon={Lock}
            state={fieldState(touched.passwordConfirm, valid.passwordConfirm)}
            hint={touched.passwordConfirm
              ? (valid.passwordConfirm
                ? { type: 'is-ok', text: 'Las contraseñas coinciden' }
                : { type: 'is-error', text: 'Las contraseñas no coinciden' })
              : null}
          >
            <input
              id="register-password-confirm"
              name="new-password-confirm"
              type={showPasswordConfirm ? 'text' : 'password'}
              value={form.passwordConfirm}
              onChange={(event) => updateField('passwordConfirm', event.target.value)}
              onBlur={() => touchField('passwordConfirm')}
              autoComplete="new-password"
              maxLength={PASSWORD_MAX}
              aria-invalid={touched.passwordConfirm && !valid.passwordConfirm}
            />
            <button
              type="button"
              className="auth-toggle"
              onClick={() => setShowPasswordConfirm((previous) => !previous)}
              aria-label={showPasswordConfirm ? 'Ocultar confirmación' : 'Mostrar confirmación'}
            >
              {showPasswordConfirm ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </AuthField>
        </div>
      </section>

      <button type="submit" className="auth-submit" disabled={submitting} aria-busy={submitting}>
        <UserPlus size={18} aria-hidden="true" />
        {submitting ? 'Creando cuenta...' : 'Crear cuenta'}
      </button>

      {error ? <p className="auth-error" role="alert">{error}</p> : null}

      <p className="auth-switch">
        ¿Ya tienes cuenta?{' '}
        <button type="button" className="auth-switch-link" onClick={onGoToLogin}>Inicia sesión</button>
      </p>
    </form>
  )
}

export default RegisterForm
