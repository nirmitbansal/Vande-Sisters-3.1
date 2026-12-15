# 🚄 Vande Sisters 3.1 — Private Family AI Rail Portal

![Version](https://img.shields.io/badge/version-3.1-f97316?style=flat-square)
![Architecture](https://img.shields.io/badge/architecture-Web%20AI%20%2B%20Thin%20Chrome%20Extension-2563eb?style=flat-square)
![Hosting](https://img.shields.io/badge/hosting-100%25%20Zero--Cost%20Stack-10b981?style=flat-square)
![AI](https://img.shields.io/badge/AI-Gemini%20Tool--Calling%20Agent-6366f1?style=flat-square)

**Vande Sisters 3.1** is a private, zero-cost Indian Railways AI concierge, 24/7 Cloud Watchdog, and IRCTC Express Sync assistant built for family travel. It pairs a multimodal Gemini tool-calling web portal with a lightweight Chrome Extension to eliminate manual station lookups, catch Day-2/Day-3 ARP date shifts, monitor live train delays, and streamline IRCTC checkout.

---

## ✨ Key Features

### 🤖 Agentic Multimodal AI Concierge
* **Text, Voice & Ticket OCR:** Plan trips naturally in English, Hindi, or Hinglish, record direct voice prompts, or upload ticket/timetable screenshots to extract routes, dates, classes, and passenger details.
* **5-Tool Verification Loop:** Before answering, Gemini chains deterministic rail tools with transparent `🛠️` trace pills:
  * `search_direct_trains` — Scans all city terminals (e.g., Mumbai `CSMT/MMCT/LTT/BDTS`, Delhi `NDLS/NZM/ANVT`) and sorts regular and special trains chronologically.
  * `inspect_train_schedule` — Verifies real halt-by-halt timetables to catch wrong-direction or non-halting train numbers before filling the form.
  * `calculate_booking_windows` — Computes exact Train Origin Dates, 60-day ARP opening dates, and Tatkal windows.
  * `search_connecting_trains` — Discovers 1-stop junction transfers with safe layover buffers when direct trains are waitlisted.
  * `save_family_nickname` — Saves family passenger shortcuts straight from chat.
* **Live Train Analyst:** Evaluates live departures, highlights the top recommendation with a `★ AI Pick` badge, and provides 1-tap follow-up chips.
* **Resilient Free-Tier Model Rotation:** Automatically falls back across Gemini free-tier models via a passcode-protected `/api/gemini` proxy.

### 🕒 Dual-Date Engine & 24/7 Cloud Watchdog
* **Day-2 / Day-3 Shift Protection:** Automatically detects when a train originates 1–3 days before reaching your boarding station so you never miss the true IRCTC booking window.
* **8:00 AM IST Auto-ARP Mode Switch:** When a selected train's 60-day ARP window opens today (IST), Booking Mode automatically switches to **ARP** before `08:00 IST` and **NORMAL** at/after `08:00 IST`.
* **Automated Cloud Email Alerts:** Runs on GitHub Actions + GitHub Gist even when your computer is off, sending Gmail notifications for:
  * Instant confirmation upon arming
  * **60-Day ARP:** `07:00 IST` & `07:30 IST` (opens `08:00 IST`)
  * **Tatkal AC:** `09:00 IST` & `09:30 IST` (opens `10:00 IST`)
  * **Tatkal Non-AC:** `10:00 IST` & `10:30 IST` (opens `11:00 IST`)
  * **Travel-Day Live Delays & Recoveries:** Delay minutes, revised departure time, suggested leave-home time, and a 2-sentence AI Concierge Briefing.

### ⚡ Thin Chrome Extension Bridge & Portal Polish
* **1-Click IRCTC Express Sync:** Bridges the web dashboard to IRCTC via `window.postMessage`, supporting **Normal**, **ARP**, **Tatkal**, **Premium Tatkal**, **Ladies**, and **Sr. Citizen** quotas, **Backup Class** fallback, **Family Nicknames**, and **Saved Trips**.
* **Multi-Theme Obsidian-Glass UI:** Includes a 4-color theme switcher (**Vande Saffron**, **Rajdhani Indigo**, **Konkan Emerald**, **Jaipur Pink**) with cursor-tracking spotlight effects and a live boarding-pass preview.
* **Shared Booking Success Ledger:** Displays a live, PNR-deduplicated counter of successfully booked tickets in the footer backed by `vande-stats.json` in GitHub Gist.
* **Built-In Family Feedback:** Floating feedback modal delivering reports directly to your alert email.

---

## 🏗️ Project Structure

```text
Vande-Sisters-3.1/
├── .github/workflows/
│   └── watchdog.yml          # Scheduled GitHub Actions runner for 24/7 cloud alerts
├── extension/
│   ├── manifest.json         # Chrome Extension (Manifest V3)
│   ├── background.js         # Extension state & booking notification relay
│   ├── bridge.js             # Webapp <-> Extension postMessage bridge
│   ├── content.js            # IRCTC autofill & booking confirmation detector
│   ├── popup.html / popup.js # Extension quick-status popup
│   └── icon.png
├── scripts/
│   └── run-watchdog.mjs      # Cloud Watchdog engine (ARP, Tatkal & live delay emails)
└── webapp/
    ├── index.html            # Main obsidian-glass portal & 4-theme UI
    ├── app.js                # Booking form state, Saved Trips, Family Nicknames & sync
    ├── ai.js                 # Multimodal Gemini tool-calling agent & Live Train Analyst
    ├── watchdog-ui.js        # Dual-Date calculator, route guardrails & 8 AM Auto-ARP switch
    ├── feedback.js           # Feedback modal & booking alert fallback relay
    ├── updates.js            # Portal update helpers
    └── api/                  # Vercel serverless functions
        ├── auth.js           # Family passcode verification
        ├── gemini.js         # Protected Gemini proxy
        ├── railradar.js      # Protected RailRadar proxy
        ├── connect.js        # 1-stop connecting train finder
        ├── watchdog.js       # GitHub Gist CRUD for cloud alerts
        └── notify.js         # Gmail alerts & shared booked-tickets counter (vande-stats.json)
```

---

## 🚀 Deployment & Setup

### 1. Vercel Environment Variables
Deploy the `webapp/` directory to Vercel and add these environment variables under **Project Settings → Environment Variables**:

| Variable | Purpose |
| :--- | :--- |
| `FAMILY_PASSCODE` | Private passcode required to unlock the hosted portal and API routes |
| `GEMINI_API_KEY` | Google AI Studio free-tier API key |
| `RAILRADAR_API_KEY` | RailRadar API key for live train schedules and routes |
| `GIST_ID` | Private GitHub Gist ID storing `vande-trips.json` and `vande-stats.json` |
| `GIST_TOKEN` | GitHub Personal Access Token (`gist` scope) |
| `GMAIL_USER` | Gmail address used to send Watchdog and feedback emails |
| `GMAIL_APP_PASSWORD` | Gmail App Password for SMTP delivery |
| `ADMIN_ALERT_EMAIL` | *(Optional)* Recipient email for feedback and booking success alerts |
| `INITIAL_BOOKED_COUNT` | *(Optional)* Starting offset for the footer booking ledger (defaults to `8`) |

### 2. GitHub Actions Secrets (Cloud Watchdog)
Add `GIST_ID`, `GIST_TOKEN`, `RAILRADAR_API_KEY`, `GEMINI_API_KEY`, `GMAIL_USER`, and `GMAIL_APP_PASSWORD` under **Repository Settings → Secrets and variables → Actions** to activate the 24/7 Cloud Watchdog workflow.

### 3. Install the Chrome Extension
1. Download the latest `extension` package from **Releases** (or use the local `extension/` folder) and extract it to a permanent location.
2. Open `chrome://extensions/` in Google Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the `extension/` folder containing `manifest.json`.
4. Open your hosted portal URL, unlock with your family passcode, and confirm the top-right status badge turns green (**Extension Connected**).

---

## ⚠️ Disclaimer

Built strictly for private family trip planning and personal IRCTC convenience. Users remain responsible for completing IRCTC login, CAPTCHA verification, Aadhaar authentication, and final payment directly on IRCTC.
