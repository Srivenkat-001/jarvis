# Skydive macOS Companion Agent

Run this helper on your Mac so **Skydive / "Hey Jarvis"** can actually open, close, quit, minimize, maximize, resize, type into, click inside, and screenshot **real macOS apps** (Safari, Finder, Mail, Excel, Slack, Notes, Spotify, etc.).

## Quick Setup (macOS)

1. Export or clone this project onto your Mac.
2. Open **Terminal** in the project folder and run:
   ```bash
   npm install
   npm run mac-agent
   ```
   *(Or double-click `mac-companion/Start-Skydive-Mac.command` after running `chmod +x mac-companion/Start-Skydive-Mac.command` once.)*
3. Terminal will print a **Pairing Token** (for security, only your Skydive tab with this token can send commands to your Mac).
4. In Skydive, open **Permissions → Mac Desktop Bridge**, paste the token, and click **Connect Mac**.
5. When macOS prompts, grant **Terminal** permission under:
   - **System Settings → Privacy & Security → Accessibility** (for quitting/minimizing/moving windows, shortcuts, typing, and clicking)
   - **System Settings → Privacy & Security → Screen Recording** (for live screenshots)
6. *(Optional, for fastest mouse clicking)* Install `cliclick`:
   ```bash
   brew install cliclick
   ```

## Security Notes
- Listens strictly on `127.0.0.1:4199` (your Mac only — never accessible from the internet).
- Uses a fresh random pairing token every session.
- Uses argument arrays (`execFile`) instead of shell interpolation.
- Respects Skydive **Guide** mode (prevents mutations) and **Stop / Escape**.
