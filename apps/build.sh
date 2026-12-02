#!/usr/bin/env bash
# build.sh — à la racine du projet
#
#   ./build.sh
#     1. installe les dépendances si besoin
#     2. compile le server (TypeScript)
#     3. lance le server (npm start) dans un NOUVEAU terminal
#     4. lance la console (npm run dev) dans le terminal courant
#
# Dossiers : server/ (back) et console/ (front) — modifie les deux lignes ci-dessous si besoin
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACK="$ROOT/server"
FRONT="$ROOT/console"

# ---------- Vérifications ----------
command -v node >/dev/null 2>&1 || { echo "❌ Node.js n'est pas installé (v26 requis)." >&2; exit 1; }
[[ -d "$BACK"  ]] || { echo "❌ Dossier introuvable : $BACK"  >&2; exit 1; }
[[ -d "$FRONT" ]] || { echo "❌ Dossier introuvable : $FRONT" >&2; exit 1; }

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
(( NODE_MAJOR >= 26 )) || echo "⚠️  Node $(node -v) détecté : la version 26 ou plus est recommandée."

# ---------- Dépendances ----------
for dir in "$BACK" "$FRONT"; do
  if [[ ! -d "$dir/node_modules" ]]; then
    echo "📦 npm install dans $(basename "$dir")/ ..."
    (cd "$dir" && npm install)
  fi
done

# ---------- Compilation du server (npm start lance dist/index.js) ----------
echo "🏗️  Compilation du server ..."
(cd "$BACK" && npm run build)

# ---------- Lancement du server dans un autre terminal ----------
BACK_CMD="cd \"$BACK\" && npm start; echo; echo '--- Server arrêté ---'; exec bash"

open_terminal() {
  case "$(uname -s)" in
    Darwin)
      osascript >/dev/null <<OSA
tell application "Terminal"
  activate
  do script "cd \"$BACK\" && npm start"
end tell
OSA
      ;;
    MINGW*|MSYS*|CYGWIN*)
      cmd.exe //c start "Lobby - server" bash -c "$BACK_CMD"
      ;;
    *)
      if   command -v gnome-terminal    >/dev/null 2>&1; then gnome-terminal -- bash -c "$BACK_CMD"
      elif command -v konsole           >/dev/null 2>&1; then konsole -e bash -c "$BACK_CMD" &
      elif command -v xfce4-terminal    >/dev/null 2>&1; then xfce4-terminal -e "bash -c '$BACK_CMD'" &
      elif command -v x-terminal-emulator >/dev/null 2>&1; then x-terminal-emulator -e bash -c "$BACK_CMD" &
      elif command -v xterm             >/dev/null 2>&1; then xterm -e bash -c "$BACK_CMD" &
      else return 1
      fi
      ;;
  esac
}

echo "🚀 Lancement du server dans un nouveau terminal ..."
if ! open_terminal; then
  echo "⚠️  Aucun terminal détecté : le server tourne en arrière-plan (logs : $ROOT/server.log)"
  (cd "$BACK" && nohup npm start >"$ROOT/server.log" 2>&1 &)
  echo "    Pour l'arrêter : pkill -f 'node dist/index.js'"
fi

# Petite pause pour laisser le server démarrer avant la console
sleep 2

# ---------- Lancement de la console dans le terminal courant ----------
echo "🚀 Lancement de la console ..."
cd "$FRONT"
exec npm run dev