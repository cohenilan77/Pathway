// Master switches for the external messaging channels. Both are OFF unless the
// environment variable is exactly "true". See docs/messaging-switches.md.
export function isWhatsAppEnabled() {
  return process.env.WHATSAPP_ENABLED === 'true';
}

export function isTelegramEnabled() {
  return process.env.TELEGRAM_ENABLED === 'true';
}
