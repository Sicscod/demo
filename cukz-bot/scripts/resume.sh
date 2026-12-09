#!/usr/bin/env bash
# Undoes scripts/pause.sh: puts the cron triggers from wrangler.toml back and points Telegram at the worker again.
# Messages sent to the bot while it was paused are dropped, so it does not answer them hours late.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -z "${TELEGRAM_TOKEN:-}" ] && [ -f "$HOME/.cukz-bot.env" ]; then set -a; . "$HOME/.cukz-bot.env"; set +a; fi
: "${TELEGRAM_TOKEN:?Set TELEGRAM_TOKEN or put it in ~/.cukz-bot.env}"
npx wrangler triggers deploy
curl -fsS -X POST "https://api.telegram.org/bot${TELEGRAM_TOKEN}/deleteWebhook?drop_pending_updates=true" >/dev/null
node scripts/telegram-setup.mjs "https://cukz-bot.cukz-bot.workers.dev"
echo "Bot resumed."
