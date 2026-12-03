const fs = require('node:fs')
const crypto = require('node:crypto')

fs.mkdirSync('reports', { recursive: true })
const files = fs.readdirSync('reports').filter((name) => /\.(html|json|xml|md)$/i.test(name)).sort()
const evidence = files.map((name) => {
  const path = `reports/${name}`
  return {
    file: name,
    sha256: crypto.createHash('sha256').update(fs.readFileSync(path)).digest('hex'),
    size_bytes: fs.statSync(path).size,
  }
})
const manifest = {
  generated_at: new Date().toISOString(),
  evidence,
}
fs.writeFileSync('reports/security-evidence-manifest.json', JSON.stringify(manifest, null, 2))
console.log(JSON.stringify(manifest, null, 2))
