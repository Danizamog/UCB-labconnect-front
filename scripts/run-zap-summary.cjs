const fs = require('node:fs')
const crypto = require('node:crypto')

const reportPath = process.argv[2] || 'reports/zap-report.json'

if (!fs.existsSync(reportPath)) {
  console.error(`No existe el reporte ZAP: ${reportPath}`)
  process.exit(1)
}

const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'))
const counts = { critical: 0, high: 0, medium: 0, low: 0, informational: 0 }
const findings = []

for (const site of report.site || []) {
  for (const alert of site.alerts || []) {
    const risk = String(alert.riskdesc || '').toLowerCase()
    let severity = 'informational'
    if (risk.startsWith('critical')) severity = 'critical'
    else if (risk.startsWith('high')) severity = 'high'
    else if (risk.startsWith('medium')) severity = 'medium'
    else if (risk.startsWith('low')) severity = 'low'
    counts[severity] += alert.instances?.length || 1
    findings.push({
      title: alert.alert,
      severity,
      riskcode: alert.riskcode,
      description: alert.desc,
      solution: alert.solution,
      evidence: alert.instances?.slice(0, 3) || [],
    })
  }
}

fs.mkdirSync('reports', { recursive: true })
const buffer = fs.readFileSync(reportPath)
const summary = {
  tool: 'OWASP ZAP',
  generated_at: new Date().toISOString(),
  report_sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
  counts,
  findings,
}
fs.writeFileSync('reports/zap-summary.json', JSON.stringify(summary, null, 2))
console.log(JSON.stringify(summary, null, 2))

if (counts.critical + counts.high + counts.medium > 0) {
  console.error('ZAP detectó vulnerabilidades críticas, altas o medias.')
  process.exit(1)
}
