import { readFileSync } from 'node:fs'
import { loadEnv } from 'vite'

const env = loadEnv('production', process.cwd(), 'VITE_')
const endpoints = [
  env.VITE_GATEWAY_API_BASE_URL || 'http://localhost:8000/api/v1',
  env.VITE_POCKETBASE_URL || 'http://localhost:8090',
  (env.VITE_RESERVATION_WS_URL || 'ws://localhost:8005/v1/ws/reservations')
    .replace(/^http:/, 'ws:').replace(/^https:/, 'wss:'),
]

const allowedProtocols = ['http:', 'https:', 'ws:', 'wss:']
const safeHostname = /^(?:[a-z0-9.-]+|\[[a-f0-9:]+\])$/i
const origins = new Set()

for (const endpoint of endpoints) {
  const url = URL.parse(endpoint)
  if (url && allowedProtocols.includes(url.protocol) && safeHostname.test(url.hostname)) {
    origins.add(url.origin)
  }
}

const template = readFileSync(new URL('../nginx.conf', import.meta.url), 'utf8')
process.stdout.write(template.replace('__LABCONNECT_CONNECT_ORIGINS__', [...origins].join(' ')))
