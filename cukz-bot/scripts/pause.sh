#!/usr/bin/env bash
# Pauses the bot without deleting anything: Telegram stops sending updates to the worker,
# and the cron triggers (reminders, timetable reload) are removed. D1, KV, secrets and the worker stay.
# Undo with ./scripts/resume.sh
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -z "${TELEGRAM_TOKEN:-}" ] && [ -f "$HOME/.cukz-bot.env" ]; then set -a; . "$HOME/.cukz-bot.env"; set +a; fi
: "${TELEGRAM_TOKEN:?Set TELEGRAM_TOKEN or put it in ~/.cukz-bot.env}"
curl -fsS -X POST "https://api.telegram.org/bot${TELEGRAM_TOKEN}/deleteWebhook" | grep -q '"ok":true' && echo "Telegram webhook removed."
tmp=wrangler.paused.toml
sed 's/^crons = .*/crons = []/' wrangler.toml > "$tmp"
trap 'rm -f "$tmp"' EXIT
npx wrangler triggers deploy -c "$tmp"
echo "Bot paused. Resume with ./scripts/resume.sh"
