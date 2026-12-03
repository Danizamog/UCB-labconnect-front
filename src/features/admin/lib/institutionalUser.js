import { hasAnyPermission, hasRole } from '../../../shared/lib/permissions'

export function canCreateInstitutionalUser(user) {
  return hasRole(user, ['Administrador de Accesos']) && hasAnyPermission(user, ['crear_usuarios'])
}

export function buildInstitutionalUserPayload(form) {
  const requiredFields = ['name', 'first_name', 'paternal_surname', 'maternal_surname']
  if (requiredFields.some((field) => !String(form[field] || '').trim())) {
    throw new Error('Completa el nombre y los apellidos de la persona.')
  }
  if (!['student', 'teacher'].includes(form.profile_type)) {
    throw new Error('Selecciona un tipo de perfil válido.')
  }
  const email = String(form.username || '').trim().toLowerCase()
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Ingresa un correo institucional válido o deja el campo vacío.')
  }
  const payload = {
    name: form.name.trim(),
    profile_type: form.profile_type,
    first_name: form.first_name.trim(),
    paternal_surname: form.paternal_surname.trim(),
    maternal_surname: form.maternal_surname.trim(),
    ...(email ? { username: email } : {}),
  }
  for (const field of ['phone', 'faculty', 'career', 'campus']) {
    const value = String(form[field] || '').trim()
    if (value) payload[field] = value
  }
  return payload
}
