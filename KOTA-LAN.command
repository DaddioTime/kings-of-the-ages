#!/bin/zsh
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  case "${LC_ALL:-${LC_MESSAGES:-$LANG}}" in
    de*) echo "Nur der Gastgeber benötigt Node.js ab Version 22."
         echo "Für das Einzelspiel kannst du Kings-of-the-Ages.html direkt öffnen."
         read -r "?Mit Enter beenden." ;;
    *)   echo "Only the host needs Node.js 22 or later."
         echo "For single-player, open Kings-of-the-Ages.html directly."
         read -r "?Press Enter to exit." ;;
  esac
  exit 1
fi
exec node tools/room.cjs --lan --open
