# WhatsApp and Telegram switches

Both channels are off by default. All code, settings, dependencies and stored
data are kept.

| Variable | Effect when it is exactly `true` |
|---|---|
| `WHATSAPP_ENABLED` | WhatsApp settings, webhook, sending and the admin toggle work |
| `TELEGRAM_ENABLED` | Telegram settings, webhook, sending and Live Chat forwarding work |

While a channel is off, its webhook answers `200` and ignores the message. It is
not saved or answered, and that includes `STOP` requests.

## Before turning one back on

1. Add sender verification to its webhook. Neither has it today: WhatsApp needs
   the `X-Twilio-Signature` check, Telegram needs a webhook secret token.
2. Check opt-outs that may have been sent while the channel was off.
3. Set the variable to `true` and redeploy. The browser reads it at build time.
