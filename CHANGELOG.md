# Changelog

All notable changes to **HouseQuest** are documented in this file.

## [1.13.2] - 2026-12-18 — Cleaner Login Screen
### Changed
- **🔐 Streamlined Login Form**: Removed the default starter password banner and the redundant Username text field from the Sign In screen — simply pick your account avatar and enter your password.

## [1.13.1] - 2026-12-17 — Split Chore Admin Undo Fix
### Fixed
- **↩️ Split Chore Undo (`chore_split`)**: Enabled Admin **Undo** on both the primary and companion `chore_split` Household Log entries, reversing every participant's coins/XP/chore count, restoring the chore's previous HP, and atomically marking all linked split entries as `[UNDONE]` so they can never be double-undone.

## [1.13.0] - 2026-12-17 — More Pokémon Egg Partners, Tamagotchi Virtual Pets & Unified Partner/Trail Card
### Added
- **🥚 5 New Pokémon Egg Evolution Lines (10 Total)**: Added **Shadow** (`Gastly → Haunter → Gengar`), **Dragon** (`Dratini → Dragonair → Dragonite`), **Joy** (`Togepi → Togetic → Togekiss`), **Psychic** (`Ralts → Kirlia → Gardevoir`), and **Frost** (`Piplup → Prinplup → Empoleon`) — all with animated pixel sprites and themed habitats.
- **🐣 5 Original Tamagotchi-Style Virtual Pets (Non-Pokémon!)**: Added 5 original evolving pixel-art virtual pet lines with blinking eyes, animations, particles, and chirps for households that want a cozy pet without Pokémon: **Tama Blob** (`Bloop → Pipchi → Lumitchi`), **Mochi Cat** (`Bean Kit → Mochi Tabby → Royal Neko`), **Biscuit Pup** (`Puddle Pup → Biscuit Corgi → Captain Hound`), **Pocket Dragon** (`Hatchling → Winged Drake → Star Dragon`), and **Cottage Owl** (`Flufflet → Bramble Owl → Astral Owl`).
- **🐾 Category Filter in Partner Picker**: Filter by **All (15)**, **⚡ Pokémon (10)**, or **🐣 Virtual Pets (5)** when choosing your household partner.

### Changed
- **📐 Streamlined Unified Partner & Monthly Trail Card**: Merged the Household Partner and Monthly Quest Trail into a single compact card and removed the bulky Evolution Progress section to eliminate wasted vertical space.

## [1.12.1] - 2026-12-17 — Endless Paced Monthly Quest Trail & High-Score Records
### Changed
- **🗺️ Endless Monthly Quest Trail with Rolling Laps**: The Quest Trail no longer locks after Space 24 — completing Lap 1 awards the **Lap Finish** bonus (`+£1.00` each) and seamlessly rolls into **Lap 2 (Steps 25–48)**, **Lap 3 (Steps 49–72)**, and beyond all month long!
- **🎲 Balanced Month-Long Pacing**: Adjusted trail rolls to a **1–3 Step Die** (3 chores/quests per roll, max 2 rolls/day, `+1` Tailwind boosts) so each 24-step lap unfolds steadily across the week instead of finishing in 1–2 days.
- **🏆 Monthly High-Score Tracking**: Tracks your household's all-time best monthly step score, displays a **`🔥 NEW RECORD!`** badge when you beat prior months, and shows past monthly step scores right on the Quest Trail card.

## [1.12.0] - 2026-12-17 — Animated Pokémon Household Partner & Quest Trail Companion
### Added
- **🕹️ Animated Retro Pixel Habitat Partner**: Replaced the static emoji icon on the Household Partner card with live animated Gen 5 Pokémon sprites across all 5 evolution lines (Pikachu, Charmander, Bulbasaur, Squirtle & Eevee, plus a custom animated Pokémon Egg for Stage 0) inside a themed elemental pixel habitat.
- **✨ Interactive Click-to-Animate, Particles & Retro Chirps**: Clicking your partner (or tapping **🤗 Pet** / **✨ Cheer!**) triggers playful hop, squish, spin, or attack animations with elemental particle bursts, floating hearts, Pokémon speech bubbles, mood overlays (`Zzz` / `💢`), and optional retro 8-bit Web Audio chirps (`🔊` / `🔇` mute toggle).
- **📈 Evolution Line Preview Strip**: Added a 4-stage pixel sprite Evolution Line strip under the XP bar and upgraded the Admin **Choose Household Partner** picker with real pixel sprites.
- **🐾 Overview Hero & Monthly Quest Trail Companion**: Your live animated Pokémon partner now greets you right inside the **Overview Dashboard Hero** and stands on your active tile on the **Monthly Quest Trail** board (click either spot to make them hop & cheer!).

## [1.11.3] - 2026-12-17 — Desktop Sidebar Toggle & Icon Alignment Fix
### Fixed
- **Desktop Topbar & Sidebar Collapse Alignment**: Added flex layout to `.topbar-left` on desktop so the sidebar collapse button (`◀`/`▶`) sits cleanly side-by-side next to the HouseQuest logo instead of stacking above it, and fixed `.nav-icon` column alignment across all sidebar items.

## [1.11.2] - 2026-12-17 — Admin-Only Version Pill & Tighter Desktop Sidebar
### Changed
- **Moved Version & What’s New Pill into Admin Studio**: Removed the bottom-left version button from the sidebar (eliminating unnecessary desktop vertical scrolling) and placed an Admin-only version & update status pill right in the **⚙️ Admin Studio** header.

## [1.11.1] - 2026-12-17 — Cleaner Mobile Topbar
### Changed
- **Removed Redundant Mobile Hamburger Button**: Removed the top-left hamburger menu button on mobile (since **☰ More** in the bottom quick-bar opens the slide-out drawer), giving the mobile header extra breathing room, and moved the gold daily-reward indicator dot onto **☰ More**.

## [1.11.0] - 2026-12-17 — Major UI Polish Pack (7 Upgrades)
### Added
- **🧭 Grouped & Collapsible Desktop Sidebar**: Organized navigation into **Home**, **Chores**, **Games**, and **System** sections so everything fits cleanly on one screen, plus a persistent **◀ / ▶ Collapse** button for an icons-only mini-rail.
- **📱 Thumb-Friendly Mobile Bottom Quick-Bar + Floating `+` Button**: Quick 5-slot mobile dock (**Overview**, **Hub**, **Quests**, **Shop**, **☰ More** slide-out drawer) plus a floating **＋** Quick-Add sheet on phones.
- **🔍 Global Quick Search (`Ctrl+K` / Topbar Search)**: Instantly search across Chores, Home Vault (boiler, paint codes, warranties), Bills, Bin Days, Recipes, Pantry, Shopping Lists, Fridge Notes, Calendar Events, Birthdays, and Pets from anywhere in the app.
- **➕ Topbar Quick-Add Menu**: 1-tap dropdown from any screen to Add Shopping Item, Stick Fridge Note, Add Calendar Event/Delivery, Quick Log Pet Care, or Start a 15m Speed Clean Blitz.
- **📅 Calendar Priority Ordering, Hide Daily Chores & Week View**: Holidays, Events, Bins, Bills & Birthdays now appear first on every calendar day, with a **Hide Daily Chores** toggle and a full 7-day **Week View** alongside **Month View**.
- **📺 Kitchen Tablet / Wall Display Mode**: 1-click **📺 Wall Mode** toggle on Overview hides sidebar & topbar chrome, displays a live clock, tonight's bins, dinner, urgent tasks, shopping & fridge notes, and auto-refreshes every 60 seconds.

### Changed
- **🎯 Compact Overview Radar & Readable 2×2 Co-Op Goals**: Overview Radar caps to the top 4 urgent items on one tidy row with a **`+N more ▾`** toggle, and Quests Monthly Co-Op Goals now display in a readable **2×2 grid** with zero text truncation.

## [1.10.2] - 2026-12-17 — Free Online Recipe Search & Home Hub Layout
### Added
- **🔍 Discover Online Recipes (Free TheMealDB Integration)**: Search for meal ideas by keyword, browse categories (`Chicken`, `Pasta`, `Beef`, `Seafood`, `Vegetarian`, `Breakfast`, `Dessert`), or tap **🎲 Surprise Me!** right from **🍽️ Meal Planner** or the **+ Add Recipe** modal. Preview full ingredients & step-by-step cooking instructions, **💾 Save** directly to your Recipe Book, **🛒 Save + Add Missing to Shopping List** (auto-skipping stocked Pantry items!), or **✏️ Customize First** inside the Add Recipe form.

### Changed
- **🏡 Home Hub Position & Tab Order**: Moved **🏡 Home Hub** right under **🏠 Overview** in the navigation menu and set **🧾 Bills & Renewals** first, followed by **🗑️ Bin Days**, then the remaining Home Hub tabs.

## [1.10.1] - 2026-12-17 — Extra Bin Collection Presets
### Added
- **📦 Cardboard, 📰 Paper & 🛍️ Plastic Bags Bin Presets**: Added quick 1-tap presets (with icons, colours & notes) for **Cardboard**, **Paper**, and **Plastic Bags** in **🏡 Home Hub → 🗑️ Bin Days**.

## [1.10.0] - 2026-12-17 — Everyday Home Hub (9 New Household Features)
### Added
- **🏡 Home Hub** (single tidy sidebar section with 6 everyday tools, all backed by SQLite & full JSON Backup/Restore):
  - **🗑️ Bin Day & Recycling Schedule**: Weekly, fortnightly, 3-weekly, or monthly bin rotations with quick presets (`Black Waste`, `Blue Recycling`, `Green Garden`, `Food Caddy`). Automatically shows **"Tonight: Put out..."** on the Overview Dashboard and marks your Calendar.
  - **🧾 Bills, Subscriptions & Renewal Reminders**: Track recurring bills, insurance/broadband contract end dates, and MOT renewals with Monthly & Annual totals, Auto-Renew flags, Calendar dates, and 1-tap **✓ Paid / Renewed** (auto-advances next due date).
  - **🏠 Home Info, Warranties & Maintenance Vault**: Searchable reference vault for boiler/car service dates, appliance warranties & serial numbers, room paint colour codes, bulb/filter specs, stopcock/fuse-box notes, and tradesperson contacts.
  - **🎂 Birthdays, Anniversaries & Secret Gift Ideas**: Yearly countdowns with automatic age calculation on Calendar & Overview, plus per-occasion **🎁 Gift Ideas** that default to **🔒 Private to Me** (strictly hidden server-side from other household accounts so surprises stay secret!).
  - **✈️ Reusable Holiday & Trip Checklists**: Starter **🏠 Leaving the House Checklist** + custom packing lists with progress bars, categories, 1-tap **♻️ Reset All**, and direct links to Holiday Mode.
  - **🐾 Pet Care & Medication Log** *(toggleable in Admin Studio)*: Multi-pet cards with 1-tap **Breakfast / Dinner / Walked / Meds / Litter / Vet** timestamps (showing who fed them today) plus recurring flea/worming/booster schedules that sync to Calendar & Overview.
- **📖 Upgraded Recipe Book & 🥫 Pantry / Freezer Inventory** (right inside **🍽️ Meal Planner**):
  - Full Recipe Book with prep times, servings, full cooking instructions view, search/category filters, and 1-tap **📅 Plan Meal**.
  - **🥫 Pantry & Freezer Inventory** with Freezer/Fridge/Cupboard/Supplies locations, Use-By alerts on Overview, 1-tap **🛒 Ran Out → Shop**, and smart Recipe-to-Shopping sync that automatically skips ingredients already stocked in your Pantry!
- **📅 Shared Family Events & Deliveries on Calendar**: Add Deliveries (`📦`), Appointments (`🩺`), Guests (`👥`), Travel/Shifts (`🚗`), and Reminders (`📌`) directly on the Calendar with time, multi-day range, and Overview **Household Radar** visibility.

## [1.9.2] - 2026-12-17 — Casino Play 4 Fun & Pack Arena Open 4 Fun
### Added
- **🎮 Casino — Play 4 Fun Mode**: Toggle between **🪙 Real Coins** and **🎮 Play 4 Fun** at the top of the Casino to play all 7 games (`Blackjack`, `Roulette`, `777 Slots`, `Mines`, `Plinko`, `Hi-Lo`, `Scratch Cards`) completely free! Zero coins are spent or credited, daily wager limits & stats remain untouched, and in-memory Play 4 Fun sessions are completely isolated from real sessions.
- **🎮 Pack Arena — Open 4 Fun (Free Preview)**: Tap **🎮 Open 4 Fun** on any booster pack to spin the 3D pack ring, tear open the foil pack, and see the exact card you *could* have pulled (with market value and simulated profit/loss)—without spending coins or saving anything to your Vault, Pulldex, or Activity Log.

### Changed
- **Cleaner Login Screen**: Removed the subtitle line below the household title on the Login Screen for a cleaner, tighter layout.

## [1.9.1] - 2026-12-17 — Mobile Firefox & Cross-Browser Login Stability
### Fixed
- **Mobile Firefox Password Keyboard & Scroll-Up Bug**: Fixed the root viewport (`html`/`body`), mobile `.auth-screen` layout (`min-height: auto; justify-content: flex-start`), seasonal overlay `resize` guard (ignores height-only soft-keyboard resizes while an input is focused), and in-place avatar switching (`selectLoginAvatar` no longer destroys/rebuilds the login DOM) so tapping the password field on Mobile Firefox keeps the keyboard open with zero scroll jump.
- **Cross-Browser Login & Registration Polish**:
  - Removed `maximum-scale=1.0` from viewport meta and set mobile form inputs to `16px` font size to prevent iOS Safari auto-zoom while preserving full accessibility zoom.
  - Added Show/Hide password toggles (`👁️`/`🙈`), inline error banners visible above mobile keyboards, double-submit protection, proper `<label for="...">` associations, and `autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint` attributes for seamless Firefox, Chrome, Safari, and password manager autofill support.

## [1.9.0] - 2026-12-17 — Overview Dashboard & Seasonal Theme Overlays
### Added
- **❄️ Toggleable Seasonal Theme Overlays (Layer on Top of Any Theme)**: Enable **Christmas Snow** (falling snowflakes + twinkling fairy-light garland), **Halloween** (drifting bats & embers), **Spring Blossoms**, **Summer Breeze**, **Autumn Leaves**, **New Year Sparkles**, **Auto (By Season)**, or **Off** on top of any Light, Dark, or Pokémon theme! Configurable per user in **🎨 Theme Picker** / **Account Profile** and household-wide (including the Login Screen!) in **Admin Studio → Accounts & Settings**.
- **🏠 Overview Dashboard (Default Landing Page)**: Calm 2×2 Kitchen Wall Hub giving an instant at-a-glance snapshot of the household:
  - **Top Status Banner**: Overall House Cleanliness HP ring, date, Mascot mood, Monthly Co-Op progress, Holiday Mode indicator, quick **⏱️ 15m Blitz** & **🎡 Daily Spin** buttons, and a **🍽️ Tonight's Dinner** spotlight.
  - **🧹 Rooms & Urgent Tasks**: Color-coded Room HP mini-bars (click any room to jump straight into it) + top urgent chores & due-today quests with 1-tap **✓ Done**.
  - **🛒 Shared Shopping**: Live unchecked household items with 1-tap check-off and an inline **Quick Add Grocery** bar right on the dashboard.
  - **📝 Fridge Notes & Activity**: Pinned & latest magnetic Post-It notes straight from the Shared Fridge Door + recent household completions.
  - **🍽️ Meal Plan (Bottom Quadrant)**: Today's Lunch & Dinner cards plus a **Tomorrow's Dinner** preview strip.

## [1.8.0] - 2026-12-17 — Fridge Post-It Notepad, Team Speed Clean Blitz & Mobile Casino Grid
### Added
- **📝 Fridge Post-It Notepad (Shared Fridge Board + Private Notes)**: Stick colourful magnetic Post-It notes onto your household's shared brushed-steel Fridge Door — or keep personal memos in your own **🔒 Private Notes** board (strictly private per user, server-side enforced). Includes 6 pastel Post-It colours, 10 fridge magnets, Pin-to-Top, live search, colour filters, and full JSON backup/restore support.
- **🤝 Team & Split Mode for 15-Minute Speed Clean Blitz**: Pick who completed each Blitz chore individually (e.g. partner tackles one big chore while you handle the other three), tap **🤝 50/50** on any individual Blitz task, or toggle **🤝 Split All Tasks** to split the entire Blitz with your partner or whole household.

### Changed
- **📱 Mobile Casino Game Picker**: Replaced the horizontally scrollable Casino tab bar with a clean 3-3-1 wrapped grid (full-width **🎫 Scratch Cards** button on row 3) so all 7 Casino games fit cleanly on phones with zero sideways scrolling or text clipping.

## [1.7.0] - 2026-12-16 — Casino (7 Games) & Internet Security Hardening
### Added
- **🎰 Toggleable Casino (Independent from Pack Arena)**: Run **Both** (Pack Arena + Casino), **Pack Arena Only**, **Casino Only**, or **Chores-Only** per household! Toggleable anytime in **Admin Studio → Accounts & Settings** and selectable when creating new households.
- **7 Server-Side Casino Games**:
  - **🃏 Blackjack (21)**: Hit, Stand, Double Down, Dealer hits soft 17, 6:5 Blackjack.
  - **🎡 Roulette**: Large animated Double-Zero (`0`/`00`) wheel with spinning ring & orbiting/dropping ivory ball (Red/Black, Odd/Even, 1–18/19–36, Dozens, and Straight `#0–36`).
  - **🎰 HouseQuest 777 Slots**: Classic one-armed bandit cabinet with chase marquee bulbs, click/drag pulling lever arm, and 3 vertically rolling drum reels.
  - **💣 Mines (5×5 Grid)**: Pick `3`, `5`, `10`, or `15` bombs, uncover gems for rising multipliers, and Cash Out anytime.
  - **📍 Plinko Pyramid**: `8` or `12` rows with `Low / Medium / High` risk, live animated bouncing ball drop & glowing peg impacts.
  - **🃏 Hi-Lo Streak**: Guess Higher or Lower on consecutive cards and Cash Out anytime.
  - **🎫 Instant Scratch Cards**: `£0.50 Bronze`, `£1.00 Silver`, and `£2.00 Gold` real touch/mouse rub-to-scratch metallic foil cards.
- **Economy Controls & Analytics**: Configurable Casino Difficulty (`Standard`, `Balanced`, `Tough`), Max Bet cap (`£5` default), Daily Wager Limit (`£25` default), Kiosk-mode protection, automatic JSON backups (`casino_history`), and a **Casino Stats** card inside **Household → 📊 Insights & Analytics**.
- **🔔 Per-User Phone & Browser Push Notifications (`🔔 Alerts`)**: Every household member (not just Admins!) now has a top-bar & mobile-drawer **🔔 Alerts** button to enable/disable native Phone & Browser Push on their own devices, send test pushes, and choose which individual alert events they personally receive.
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
- **Household Insights & Slipping-Chore Analytics**: 30-day player splits, busiest cleaning days chart, frequently slipping chores tracker, and Pack Arena stats.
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
