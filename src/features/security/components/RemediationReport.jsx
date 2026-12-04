const ZAP_FINDINGS = [
  { id: 1, finding: 'Respuestas 500 en /api/v1/roles', severity: 'Baja', control: 'Credenciales de PocketBase corregidas y servicio reconectado; el error ya no es 500', before: 25, after: 0, status: 'Resuelto' },
  { id: 2, finding: 'Cabecera X-Content-Type-Options ausente', severity: 'Baja', control: 'Middleware en el gateway que agrega nosniff', before: 2, after: 0, status: 'Resuelto' },
  { id: 3, finding: 'Cabecera Cross-Origin-Resource-Policy ausente', severity: 'Baja', control: 'Middleware en el gateway con cross-origin', before: 2, after: 0, status: 'Resuelto' },
]

const OPEN_FINDINGS = [
  { id: 4, finding: 'Credenciales de superusuario de PocketBase y SECRET_KEY compartidos en el chat', severity: 'Alta', control: 'Están solo en .env, que Git ignora', pending: 'Rotar la contraseña del superusuario y el SECRET_KEY' },
  { id: 5, finding: 'El registro revela si un correo ya tiene cuenta', severity: 'Media', control: 'Ninguno', pending: 'Límite de intentos por IP y mensaje genérico' },
  { id: 6, finding: 'El registro no verifica el correo', severity: 'Media', control: 'Dominio institucional para estudiantes y docentes; rol Invitado por defecto', pending: 'Enlace de verificación por correo' },
]

function RemediationReport() {
  return (
    <div className="security-remediation">
      <p className="security-remediation-note">
        Evidencia de validación: escaneo OWASP ZAP en modo API sobre las 33 rutas publicadas por el gateway.
        Antes y después del control, con 0 alertas altas y 0 medias en el re-escaneo.
      </p>

      <h3>Hallazgos de ZAP corregidos</h3>
      <div className="security-table-scroll" tabIndex={0} role="region" aria-label="Hallazgos de ZAP corregidos">
        <table className="security-table">
          <thead>
            <tr>
              <th>No.</th>
              <th>Hallazgo</th>
              <th>Severidad</th>
              <th>Control aplicado</th>
              <th>Antes</th>
              <th>Después</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {ZAP_FINDINGS.map((row) => (
              <tr key={row.id}>
                <td>{row.id}</td>
                <td><strong>{row.finding}</strong></td>
                <td>{row.severity}</td>
                <td>{row.control}</td>
                <td>{row.before}</td>
                <td>{row.after}</td>
                <td><span className="security-badge is-success"><span aria-hidden="true" />{row.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Pendientes de severidad alta y media</h3>
      <div className="security-table-scroll" tabIndex={0} role="region" aria-label="Pendientes de severidad alta y media">
        <table className="security-table">
          <thead>
            <tr>
              <th>No.</th>
              <th>Hallazgo</th>
              <th>Severidad</th>
              <th>Control actual</th>
              <th>Pendiente</th>
            </tr>
          </thead>
          <tbody>
            {OPEN_FINDINGS.map((row) => (
              <tr key={row.id}>
                <td>{row.id}</td>
                <td><strong>{row.finding}</strong></td>
                <td>{row.severity}</td>
                <td>{row.control}</td>
                <td><span className="security-badge is-warning"><span aria-hidden="true" />{row.pending}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default RemediationReport
