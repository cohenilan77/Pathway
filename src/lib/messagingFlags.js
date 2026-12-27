/* global __WHATSAPP_ENABLED__, __TELEGRAM_ENABLED__ */
// Filled in at build time by vite.config.js from the same WHATSAPP_ENABLED and
// TELEGRAM_ENABLED variables the server reads (lib/messaging-flags.js).
export const WHATSAPP_ENABLED = typeof __WHATSAPP_ENABLED__ !== 'undefined' && __WHATSAPP_ENABLED__ === true;
export const TELEGRAM_ENABLED = typeof __TELEGRAM_ENABLED__ !== 'undefined' && __TELEGRAM_ENABLED__ === true;
