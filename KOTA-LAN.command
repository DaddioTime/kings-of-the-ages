#!/bin/zsh
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  echo "Für eine Netzwerkpartie benötigt der Gastgeber Node.js ab Version 20."
  if [[ -f Kings-of-the-Ages.html ]]; then
    echo "Für das Einzelspiel kannst du Kings-of-the-Ages.html direkt öffnen."
  fi
  read -r "?Mit Enter beenden."
  exit 1
fi
exec node tools/room.cjs --lan --open
