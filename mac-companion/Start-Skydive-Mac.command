#!/bin/bash
cd "$(dirname "$0")/.."
echo "Starting Skydive macOS Companion Agent..."
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is required. Install it from https://nodejs.org and try again."
  read -r -p "Press Enter to exit..."
  exit 1
fi
if [ ! -d "node_modules/ws" ]; then
  echo "Installing dependencies..."
  npm install
fi
node mac-companion/skydive-mac-agent.mjs
