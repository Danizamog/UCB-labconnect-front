const DAY_MS = 86400000

export function daysUntilPasswordExpiry(expiresAt, now = Date.now()) {
  if (!expiresAt) return null
  const expiry = new Date(expiresAt).getTime()
  if (Number.isNaN(expiry)) return null
  return Math.ceil((expiry - now) / DAY_MS)
}
