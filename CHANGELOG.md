# Changelog

All notable changes to **HouseQuest** are documented in this file.

## [1.7.0] - 2026-12-16 — Virtual Casino (8 House-Edged Games)
### Added
- **🎰 Toggleable Virtual Casino (Independent from Pack Arena)**: Run **Both** (Pack Arena + Virtual Casino), **Pack Arena Only**, **Virtual Casino Only**, or **Chores-Only** per household! Toggleable anytime in **Admin Studio → Accounts & Settings** and selectable when creating new households.
- **8 Server-Side House-Edged Casino Games**:
  - **🃏 Blackjack (21)**: Hit, Stand, Double Down, Dealer hits soft 17, 6:5 Blackjack + house table rake.
  - **🎡 House Roulette**: Double-Zero (`0`/`00`) wheel (Triple-Zero in `Brutal` mode) with Red/Black, Odd/Even, 1–18/19–36, Dozens, and Straight `#0–36`.
  - **🎰 HouseQuest 777 Slots**: 3-reel animated slot machine with calibrated ~88% RTP payout table.
  - **💣 Mines (5×5 Grid)**: Pick `3`, `5`, `10`, or `15` bombs, uncover gems for rising combinatorial multipliers (with house edge), and Cash Out anytime.
  - **🚀 Crash Rocket**: Pre-rolled server-side inverse-exponential crash point with live manual Cash Out or optional Auto Cash-Out.
  - **📍 Plinko Pyramid**: `8` or `12` rows with `Low / Medium / High` risk, live SVG peg board & drop trajectory.
  - **🃏 Hi-Lo Streak**: Guess Higher or Lower on consecutive cards (ties go to the House!) and Cash Out anytime.
  - **🎫 Instant Scratch Cards**: `£0.50 Bronze`, `£1.00 Silver`, and `£2.00 Gold` 6-panel match-3 foil scratch tickets.
- **Economy Safeguards & Analytics**: Configurable House Edge Profile (`Standard ~92% RTP`, `Casino Default ~88% RTP`, `Brutal ~82% RTP`), Max Bet cap (`£5` default), Daily Wager Limit (`£25` default), Kiosk-mode protection, automatic JSON backups (`casino_history`), and a **Virtual Casino Economy & House Edge** card inside **Household → 📊 Insights & Analytics**.
- **🔒 Reverse Proxy & Public Internet Security Hardening**: Automatic `Secure` session/household cookies + `Strict-Transport-Security` when served behind `X-Forwarded-Proto: https`, HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options` with optional `ALLOW_IFRAME=1`, `Referrer-Policy`, `Permissions-Policy`), bounded brute-force rate limiting on Login, Registration & Home Assistant API keys, Self-Registration defaulted OFF on new households, and an in-app **Public Internet Security Checklist** inside **Admin Studio → Accounts & Settings**.

## [1.6.0] - 2026-12-16 — Multi-Household, Chores-Only Mode & Versioning
### Added
- **App Versioning, Live Update Checker & In-App Changelog**: View your installed version and commit SHA in the sidebar, check GitHub for newer releases, and browse what's new, changed, or fixed right inside the app.
- **Optional Chores-Only Mode (Toggleable Pack Arena)**: Any household can disable Pack Arena, Card Vault, Pulldex, Trade-Up Forge, and pack odds in **Admin Studio → Accounts & Settings** (or when creating a household) — Daily Wheel & Quest Trail automatically switch to pure coin/XP rewards.
- **Multi-Household Hosting (Server Admin Managed)**: Run unlimited completely isolated households on a single HouseQuest server (`data/households/<slug>.db`), with a **Choose Your Household** picker on the Login Screen, direct bookmark links (`/?h=<slug>`), automatic Pokémon catalog sharing, and automatic multi-household Home Assistant routing.
- **Pre-Built Multi-Arch Docker Images**: Automated GitHub Actions builds (`linux/amd64` + `linux/arm64`) published to `ghcr.io/stewling/housequest:latest` with Watchtower auto-update labels.

### Fixed
- Polished modal header close-button alignment, double-emoji Mascot orb sizing, and Insights 30-day player contribution progress bar colors.

## [1.5.0] - 2026-12-16 — Mascot Evolution, Quest Trail, Trade-Up Forge & Power Features
### Added
- **Growing House Mascot (Pokémon Partner Evolution)**: 5 selectable starter lines that evolve as the household completes chores, with live mood reactions to House Cleanliness.
- **Monthly Pokémon Region Quest Trail**: Co-op 24-space monthly board game rotating across Kanto, Johto, Hoenn, and Sinnoh where chores earn dice rolls for shared coin chests and rewards.
- **Vault Card Trade-Up Forge**: Sacrifice 5 unlocked duplicate Vault cards to gamble for 1 mystery Pokémon card with rare upgrade & graded slab hits.
- **Specific Weekday & Monthly Calendar Chore Schedules + Room Zones**: Schedule chores on exact weekdays (*Every Mon, Thu*) or monthly patterns (*1st Saturday monthly*) and group rooms into Zones.
- **Household Insights & Slipping-Chore Analytics**: 30-day player splits, busiest cleaning days chart, frequently slipping chores tracker, and Pack Arena RTP stats.
- **Strict Mode Approvals, Proof Photos & Kid Mode**: Optional admin approval queue with client-side compressed proof photos plus a simplified Kid Mode toggle.
- **Household Log Cheers & Daily Spotlight Mission**: Cheer teammates' completed tasks and earn a daily `+£0.25 / +20 XP` Spotlight Chore bonus.
- **Custom Split Percentages**: Slide to custom chore splits (`50/50`, `60/40`, `70/30`, `80/20`, `30/70`).
- **Native PWA Web Push (Zero-Dep RFC 8291 VAPID) & Telegram Bot Alerts**: Direct phone/browser notifications and Telegram Bot support alongside Discord, ntfy, Pushover & Home Assistant.
- **Offline Printable QR Code Stickers & NFC Quick-Complete Links**: Scan/tap to jump directly to a chore's confirm screen.
- **15-Minute Speed Clean Blitz**: Focused countdown timer targeting your 4 most urgent chores.

## [1.4.0] - 2026-12-14 — Responsive Quest Board, Smart Alerts & House Reset
### Added
- **Responsive House Quest Board**: Calm single-column **Desktop Focus Queue** (`> 768px`) with wrapped filter pills and collapsible Co-Op drawer, automatically switching to **Mobile Smart Room Accordions** (`≤ 768px`) that auto-expand urgent rooms.
- **Task Completed & Automated Task Due Soon Alerts**: Instant completion webhooks (with notes) plus a 10-minute background Due Soon checker with configurable HP threshold, anti-spam deduplication, and Holiday Mode pause.
- **Admin House Cleanliness Reset**: Reset the whole house (or a single room) to **100% Clean** or **0% Dirty** without awarding fake coins/XP.

## [1.3.0] - 2026-12-14 — Shopping Lists, Meal Planner, Pulldex, Trading & PWA
### Added
- **Shared & Private Shopping Lists + Quick Staples**: Categorized household grocery list, per-user private list, 1-tap weekly staples, and Home Assistant native `todo` sync.
- **Weekly Meal Planner & Favourite Recipes**: Mon–Sun meal board with 1-click **Send Week to Shopping List**.
- **Lifetime Set Binder (Pulldex)** & **Player-to-Player Card Trading / Gifting**.
- **Admin Undo** on recent completions, **Full JSON Backup & Restore**, **Shared Household Kiosk Login** (`Split All`), and **Installable PWA** (`manifest.json` + service worker).

## [1.2.0] - 2026-12-13 — Home Assistant Integration, Calendar & Holiday Mode
### Added
- **HACS-Ready Home Assistant Custom Integration** (`custom_components/housequest`): Pick who completed tasks directly in HA without switching accounts, plus sensors, buttons, and services.
- **Monthly Chore & Rewards Calendar + Holiday / Away Mode**: Freezes chore HP decay, shifts expiration dates, and protects streaks & Monthly Co-Op Goals while away.
- **8 Glossy Vector Booster Pack Themes**, **Account Profile & Defaults Popup**, **Task Confirmation Modals + Completion Notes**, and **Colored Cleanliness & Room HP Bars**.

## [1.1.0] - 2026-12-13 — 8 Themes, Monthly Co-Op Goals & 20-Pack 3D Arena
### Added
- **8 General & Pokémon Themes** (Light & Dark), **4 Breakable Monthly Co-Op Household Goals**, **3D Circular 20-Pack Mystery Ring**, **Swipe-to-Tear Foil Stage**, **Daily Prize Wheel**, **Weekly Goals & Equipable Badges**, and **TCGdex API v2** full 22,000+ card sync.

## [1.0.0] - 2026-12-13 — Initial Release
### Added
- Multi-user TidyQuest-inspired household chore RPG with decaying room health bars, Real-Life Reward Shop, TidyQuest JSON/SQLite backup importer, CrownCards-style Pack Arena (£0.80 → £1,000), Personal Card Vault, and Admin Studio.
