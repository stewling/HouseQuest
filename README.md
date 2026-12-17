# ⚡ HouseQuest

A self-hosted, multi-user **all-in-one household hub & chore RPG** — **based on [TidyQuest](https://github.com/TidyQuest/TidyQuest)** — combining everyday home management (bills, bin days, meal planning, online recipes, pantry, shopping, fridge notes, calendar & pet care) with gamified chores, real-life rewards, an optional **Pokémon TCG Pack Arena** ([TCGdex API](https://tcgdex.dev/)), and an optional **7-game Casino**.

> **Zero external npm dependencies** • **Node.js 22.5+ & SQLite** • **Multi-Arch Docker (`amd64` / `arm64`)** • **Multi-Household Ready**

![Overview Dashboard — Kitchen Wall Hub](docs/screenshots/01-overview.png)

---

## 📸 Screenshots

| 🏡 Home Hub (Bills, Bins, Vault, Pets) | 🧹 Quests & Chores Board |
| :---: | :---: |
| ![Home Hub](docs/screenshots/02-homehub.png) | ![Quests Board](docs/screenshots/03-quests.png) |

| 🍽️ Meal Planner, Online Recipes & Pantry | 📅 Monthly Calendar & Events |
| :---: | :---: |
| ![Meal Planner](docs/screenshots/04-meals.png) | ![Calendar](docs/screenshots/05-calendar.png) |

| 📝 Shared & Private Fridge Notes | 🎴 Pack Arena (3D Packs + Open 4 Fun) |
| :---: | :---: |
| ![Fridge Notes](docs/screenshots/06-notes.png) | ![Pack Arena](docs/screenshots/07-pack-arena.png) |

| 🎰 Casino (7 Games + Play 4 Fun) |
| :---: |
| ![Casino](docs/screenshots/08-casino.png) |

---

## ✨ Features

### 🏠 Everyday Household & Home Hub
- **Overview Dashboard (Kitchen Wall Hub)**: At-a-glance House HP, tonight's dinner, room health bars, urgent chores, shared shopping quick-add, fridge notes, and a smart **Household Radar** strip.
- **🧾 Bills & Renewals**: Track recurring bills, insurance/broadband end dates, and auto-renewals with monthly/annual totals and 1-tap **✓ Paid / Renewed**.
- **🗑️ Bin Day & Recycling Schedule**: Weekly/fortnightly/3-weekly/monthly bin rotations (Black, Recycling, Cardboard, Paper, Plastic Bags, Garden, Food Caddy) with *"Tonight: Put out..."* alerts.
- **🏠 Home Vault**: Searchable store for boiler/MOT service dates, appliance warranties, room paint codes, filter sizes, stopcock/fuse-box notes, and tradesperson contacts.
- **🎂 Birthdays & Secret Gift Ideas**: Yearly countdowns with age calculation plus per-person gift lists kept **🔒 Private** to each user so surprises aren't spoiled.
- **✈️ Reusable Trip Checklists & Holiday Mode**: Packing & leaving-the-house checklists (with 1-click reset) paired with **Holiday Mode** to pause chores, streaks, and goals while away.
- **🐾 Pet Care & Meds Log** *(toggleable)*: 1-tap feeding/walk/vet logs with timestamps plus recurring flea/worming/booster reminders.
- **🍽️ Meal Planner, Online Recipe Book & 🥫 Pantry**: Weekly meal calendar, free online recipe search & randomizer ([TheMealDB](https://www.themealdb.com/)), cooking steps, freezer/cupboard expiry tracking, and smart **1-click Shopping Sync** that skips items already stocked in your Pantry.
- **🛒 Shared & Private Shopping Lists**: Categorized lists with 1-tap **Usual Shop Staples**.
- **📝 Fridge Post-It Notes**: Magnetic shared household fridge board + strictly private personal notes.
- **📅 Monthly Calendar**: Chores, recurring quests, family events, deliveries, bins, bills, birthdays, holidays, and Day-Off passes in one view.

### 🧹 Gamified Chores & Co-Op
- **Decaying Room & Chore HP**: Responsive **Desktop Focus Queue** and **Mobile Smart Room Accordions** with flexible daily/weekly/weekday/monthly/6-month schedules.
- **🤝 4 Monthly Co-Op Goals**: Shared household challenges (including breakable pacts) plus **custom chore splits** (50/50, 70/30, etc.) and **15-Minute Speed Clean Blitz** with Team/Split mode.
- **🎁 Real-Life Reward Shop**: Spend earned coins on household perks (*Day Off Pass* with streak shield, *Pick a Takeaway*, etc.) and schedule them on the Calendar.
- **🏷️ Printable QR / NFC Stickers, 🛡️ Approvals & 👶 Kid Mode**: Offline QR/NFC chore completion tags, optional photo-proof approvals, simplified Kid Mode, Household Mascot, and Quest Trail.

### 🎴 Optional Pack Arena & 🎰 Casino *(Both Independently Toggleable)*
- **Run Both, Either One, or Chores-Only**: Enable or disable Pack Arena and Casino per household in Admin Studio.
- **🎴 Pack Arena**: 3D foil booster pack carousel (8 selectable pack styles) powered by [TCGdex](https://tcgdex.dev/), personal Card Vault, Set Binder (Pulldex), Player Trading, Trade-Up Forge, Daily Prize Wheel, and **🎮 Open 4 Fun** (free preview pulls, nothing saved).
- **🎰 Casino**: 7 games (**Blackjack**, animated **Roulette**, classic **777 Slots**, **Mines**, animated **Plinko**, **Hi-Lo**, rub-to-scratch **Scratch Cards**) with configurable limits plus **🎮 Play 4 Fun** free practice mode.

### 🔐 Accounts, Themes & Integrations
- **Multi-Household & Shared Kiosk Account**: Host isolated households on one server (`/?h=<slug>`), plus an optional shared household login for kitchen tablets.
- **🎨 8 Themes + ❄️ 6 Seasonal Overlays**: Light, Dark, and Pokémon themes with toggleable overlays (*Christmas Snow*, *Halloween*, *Spring*, *Summer*, *Autumn*, *New Year*, or *Auto*).
- **🔔 Phone/Browser Push, Webhooks & Home Assistant**: Per-user Web Push alerts, Discord/ntfy/Pushover webhooks, native **Home Assistant** integration (`homeassistant/`), 1-click JSON Backup/Restore, and automatic HTTPS reverse-proxy security hardening.

---

## 🚀 Quick Start

### Docker Compose (Recommended)
Pre-built multi-arch images (`linux/amd64`, `linux/arm64`) are published to GHCR on every push:

```yaml
services:
  housequest:
    image: ghcr.io/stewling/housequest:latest
    container_name: housequest
    restart: unless-stopped
    ports:
      - "3000:3000"
    volumes:
      - ./data:/app/data
    environment:
      - PORT=3000
      - DATA_DIR=/app/data
      - TZ=Europe/London
      # - ALLOW_IFRAME=1  # Uncomment if embedding in Home Assistant iframe
    labels:
      - "com.centurylinklabs.watchtower.enable=true"
```

```bash
docker compose up -d
```

### Local (Node.js 22.5+, Zero Dependencies)
```bash
node server.js
```
Open **http://localhost:3000**.

- **Starter Accounts**: `admin` (Admin) and `player2` (Member), password `housequest` — change passwords immediately before exposing online (see the built-in **🔒 Security Checklist** in **Admin Studio → Accounts & Settings**).
- **Home Assistant**: See [`homeassistant/README.md`](homeassistant/README.md) for the custom integration.
- **Changelog**: See [`CHANGELOG.md`](CHANGELOG.md).

---

## 🙏 Credits
- **[TidyQuest](https://github.com/TidyQuest/TidyQuest)** — Inspiration and foundation for HouseQuest's chore RPG, decaying room health, separate accounts, and reward shop.
- **[TCGdex](https://tcgdex.dev/)** — Free public Pokémon TCG API v2 powering the card catalog and artwork.
- **[CrownCards](https://www.crowncards.com/)** — Inspiration for the 3D booster pack carousel and pack-ripping flow.
- **[TheMealDB](https://www.themealdb.com/)** — Free public recipe API powering online meal discovery.
