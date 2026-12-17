# ⚡ HouseQuest — Household Chores × Pokémon Pack Ripper x Casino

A self-hosted, multi-user household cleaning, chores, and to-do web application **based on [TidyQuest](https://github.com/TidyQuest/TidyQuest)**, supercharged with a **CrownCards**-style casino-odds Pokémon TCG pack-ripping economy powered by the free public **[TCGdex API v2](https://tcgdex.dev/)**.

Complete decaying room chores, recurring quests, and breakable Monthly Co-Op Household Goals to earn GBP (£) coins and XP — then spend your earnings on real-life household rewards (*"A Day Off"*, *"Pick A Takeaway"*) or gamble them on glossy foil Pokémon booster packs from **£0.80** up to **£1,000.00**, selling hits back to climb higher tiers or locking prized graded slabs (**PSA 9 / PSA 10 / BGS 10 Black Label**) in your personal Vault.

> **Attribution:** HouseQuest's household chore tracking, decaying room health bars, separate account login system, real-life reward catalog, and backup importer are **based on [TidyQuest](https://github.com/TidyQuest/TidyQuest)**. If you're looking for the original open-source household chore RPG, check out **[TidyQuest/TidyQuest](https://github.com/TidyQuest/TidyQuest)**!

---

## ✨ Feature Overview

### 🔐 TidyQuest-Style Separate Accounts, Profile Popup & Role Permissions
- Individual household accounts with clickable avatar login picker, `scrypt` password hashing, signed `HttpOnly` session cookies, brute-force rate limiting, **Change Password**, and **Sign Out Other Devices**.
- **Personal Profile & Defaults Popup**: Click your account pill top-right anytime to change your **Display Name**, pick your **Account Emoji** (categorized emoji picker), choose your **Default App Theme** (8 General & Pokémon themes), layer an optional **❄️ Seasonal Overlay** (*Christmas Snow & fairy lights, Halloween, Spring Blossoms, Summer Breeze, Autumn Leaves, New Year Sparkles, Auto by date, or Off* — also settable household-wide by Admins including the Login Screen!), and pick your **Default Pack Theme** (saved automatically across devices).
- **Strict Role-Based Permissions (**Admin / Parent**, **Member**, **Child**, **🏠 Shared Household Kiosk**)**: Adding/editing/deleting Rooms, Chores, and To-Dos/Quests is Admin-only, while all household members can complete tasks, split chores, rip packs, trade cards, and redeem rewards.
- **🏘️ Multi-Household Hosting (1 Server, Unlimited Isolated Families)**: The primary household's **Server Admin** can create, rename, or remove separate households right inside **Admin Studio → 🏘️ Households**. Each household runs on its own isolated SQLite database (`data/households/<slug>.db`) with separate accounts, rooms, chores, card vaults, Mascot, Quest Trail, webhooks, and Home Assistant API keys — automatically pre-loaded with your synced Pokémon card catalog! Family members simply pick their household on the **Login Screen** or bookmark their direct link (`/?h=<slug>`).
- **🧹 Independent Mode Toggles (Pack Arena, Casino, Both, or Chores-Only)**: Any Household Admin can independently toggle **🎴 Pack Arena & Pokémon Card System** and **🎰 Casino** in **Admin Studio → Accounts & Settings** (or choose them when creating a new household). Run **Both** together, **Pack Arena Only**, **Casino Only**, or **Chores-Only Mode** while keeping chores, streaks, Daily Wheel, Mascot, Quest Trail, Calendar, Shopping, Meal Planner, and the Real-Life Reward Shop!
- **🏠 Shared Household (Kiosk) Login**: Create a shared single login in **Admin Studio → Accounts** for a wall tablet, kitchen iPad, or shared phone — tap **✓ Done** on any task to pick who completed it with 1 tap (with optional completion note), or tap **🤝 Split All** to auto-split coins, XP, streaks, and Monthly Co-Op credit evenly across the whole household (while keeping personal Pack Arena / Vault / Coin wallets protected behind individual logins).

![Multi-Household Login Screen & Household Picker](docs/screenshots/01-login.png)
![Account Profile & Defaults Popup](docs/screenshots/26-account-profile.png)

---

### 🏠 Overview Dashboard (Kitchen Wall Hub)
- **At-a-Glance Daily Snapshot**: Opens directly onto a clean 2×2 Kitchen Wall Hub showing your House Cleanliness HP ring, Mascot mood, Monthly Co-Op progress, **Tonight's Dinner** spotlight, and 1-tap **⏱️ 15m Blitz** / **🎡 Daily Spin** buttons.
- **Rooms & Urgent Tasks**: Clickable color-coded Room HP mini-bars plus your top urgent chores & due-today quests with 1-tap **✓ Done**.
- **Shared Shopping + Quick Add**: Check off groceries or add a new item right from the dashboard without switching pages.
- **Fridge Notes & Today's Meal Plan**: Displays pinned Fridge Post-Its, latest household activity, Today's Lunch & Dinner, and Tomorrow's Dinner preview at the bottom.

![Overview Dashboard — Kitchen Wall Hub](docs/screenshots/43-overview-dashboard.png)
![Christmas Snow Seasonal Overlay on Vault Dark](docs/screenshots/44-seasonal-christmas.png)

---

### 🧹 Responsive Quests Board (Desktop Focus Queue + Mobile Smart Accordions), Room HP & 4 Monthly Co-Op Goals
- **Calm, Decluttered Responsive Layout**:
  - **🎯 Desktop Focus Queue (`> 768px`)**: Surfaces what actually needs doing right now (`🔥 Due Soon`) in spacious, single-column task rows with room filter pills (showing live green/amber/red HP dots), `🏠 All Chores`, and `📋 Quests` — plus a single compact Status Strip with inline colored **House Cleanliness** & **Critical Tasks** HP bars, collapsible **🤝 4 Monthly Co-Op Goals** drawer, Spin/Pack chips, and a compact **`+ Add / Manage ▾`** Admin menu.
  - **🗂️ Mobile Smart Room Accordions (`≤ 768px`)**: Automatically switches on phones so rooms with urgent chores (`≤ 50% HP`) expand automatically while healthy rooms stay collapsed as neat 1-line HP summary headers (with `Expand All` / `Collapse All` and a manual `🎯 / 🗂️` switch anytime).
- **Colored Cleanliness & Room HP Bars**: Inline colored progress bars track **House Cleanliness** (Green → Amber → Red), **Critical Tasks** (low green when under control → full red when urgent), Room HP, and individual decaying chore bars. Rescuing critical chores (`≤25% HP`) awards a **+15% Rescue Bonus**, and daily streaks build up to a **1.25× multiplier**.
- **✓ Confirmation Modal & 📝 Completion Notes**: Clicking **Done** / **Complete** opens a confirmation modal (preventing accidental taps while scrolling) where you can add an optional **Completion Note** that appears right inside the **Complete Household Log** and **Calendar Day Agenda**.
- **📅 Flexible Weekday, Monthly Pattern & Interval Chore Schedules + Room Zones**: Schedule chores by rolling hours (`Daily` up to `6 Months`), **specific weekdays** (e.g. *Every Mon, Thu* for bin nights), or **monthly calendar patterns** (e.g. *1st Saturday monthly*), and optionally group rooms into **Zones** (*Downstairs / Upstairs / Outdoors*).
- **🤝 Custom Chore Splits (50/50, 70/30, 80/20 or Auto-Split All)**: Tackled a big chore together? Click **🤝 Split** on any chore to pick your partner, slide to any custom split ratio (**50/50**, **60/40**, **70/30**, **80/20**, etc.), add an optional note, and split coins, XP, daily streak credit, and Monthly Co-Op credit cleanly.
- **🎯 Daily Spotlight Mission, ⏱️ 15-Minute Speed Clean Blitz & 🏷️ Printable QR / NFC Stickers**: Each day highlights 1 neglected chore for a **+£0.25 / +20 XP Spotlight Bonus**; tap **⏱️ 15m Blitz** for a focused 15-minute countdown of your 4 highest-impact chores; and generate offline printable **SVG QR Code stickers & NFC quick-complete URLs** (`/?complete_chore=<id>`) for any chore.
- **🛡️ Strict Mode Approvals, 📸 Proof Photos & 👶 Simplified Kid Mode**: Enable Admin approval per chore or globally for Child accounts (with client-side compressed proof photo uploads) reviewed in **Household → 🛡️ Strict Mode Approvals**, plus an optional **Kid Mode** toggle in Account Profile for larger, friendlier buttons.
- **✏️ Admin Room, Chore & Quest Management**: Admins can add, edit, or delete Rooms (name & emoji), edit every Chore (room, description, GBP/XP reward, decay interval presets from **Daily up to Monthly, 3 Months, and 6 Months**, and assigned player), and edit any To-Do/Quest.
- **One-Off To-Dos & Flexible Recurring Quests**: Track one-off errands (with optional Calendar due dates via interactive Mini Calendar picker) plus recurring quests that auto-reset on **Daily**, **Weekly**, **2 Weeks**, **Monthly**, **Quarterly**, **6 Months**, or **Yearly** schedules.
- **4 Monthly Co-Op Household Goals**: 4 shared co-op challenges are randomly drawn from the Admin-configurable pool at the start of every calendar month (no rerolling active months!), displayed in a compact 4-across highlighted strip above your room tasks.
  - **Breakable Pact Goals** (*Zero Neglect Pact*, *Rapid Rescue Squad*, *Unbroken House Chain*, *Chore-First Discipline*, *True Teamwork Pact*, *Spotless Kitchen Pact*) show live `⚠ RISK` warnings — if a rule is violated, the goal immediately locks as **✕ BROKEN** for the rest of the month with no reward!
  - Completing a goal unbroken lets **every household member** claim shared coins, XP, and bonus low-tier packs.

![Desktop Focus Queue Quests Board & Compact Status Strip](docs/screenshots/02-quests.png)
![15-Minute Speed Clean Blitz Modal](docs/screenshots/34-speed-clean-blitz.png)
![Offline Printable QR Code & NFC Sticker Modal](docs/screenshots/35-qr-nfc-sticker.png)
![Confirm Chore Completed with Optional Note](docs/screenshots/27-confirm-task-note.png)
![Split Chore Modal](docs/screenshots/24-split-chore.png)

---

### 📅 Monthly Chore & Rewards Calendar + ✈️ Holiday / Away Mode
- **Full Month Overview (Mon–Sun)**: Visualizes when every chore enters its **Critical Zone (≤25% HP)**, when it **Expires (0% HP)**, projected recurring chore cycles across the rest of the month, active To-Dos/Quests, completed task history, and Monthly Co-Op Goal deadlines.
- **✈️ Holiday / Away Mode**: Schedule when you're going away (**Whole Household Away** or **Solo Trip**). During a Whole-Household Holiday, **chore HP decay freezes completely**, recurring Daily/Weekly quest resets pause, calendar chore expiration dates automatically shift past your return date, daily chore streaks remain protected, and Monthly Co-Op Goals won't break — with a one-click **🏠 Welcome Back (End Early)** button if you return early!
- **Scheduled Rewards & 🛡️ Day Off Passes**: Displays every household member's scheduled rewards and protected Day Off days right on the calendar grid.
- **Interactive Day Agenda & Filters**: Filter by *All*, *Chores*, *Holidays & Rewards*, or *Completed*, click any day to inspect its full agenda, complete due chores directly from the calendar, or reschedule pending reward passes.

![Monthly Chore & Rewards Calendar](docs/screenshots/20-calendar.png)
![Holiday Mode Active — Everything Paused](docs/screenshots/22-holiday-mode.png)
![Calendar with Scheduled Holiday & Shifted Chores](docs/screenshots/23-calendar-holiday.png)

---

### 🛒 Shared & Private Shopping Lists, ⭐ Quick Staples & 🍽️ Weekly Meal Planner
- **🏠 Shared Household Shopping List**: Everyone in the household (including the Shared Household Kiosk login) can add items with optional quantity, category (*Produce*, *Dairy & Eggs*, *Bakery*, *Meat & Fish*, *Pantry*, *Frozen*, *Drinks*, *Household*, *Pets*, *Personal*), and notes, check items off while shopping, and clear checked items in 1 tap.
- **⭐ Quick Staples ("Usual Shop")**: Pin weekly essentials (*Milk, Eggs, Bread, Butter, Bananas, Coffee, Bin Bags, Toilet Roll*, plus your own custom staples) for 1-tap re-adding without duplicates.
- **🔒 Private Shopping List per User**: Every individual user gets their own private shopping list completely hidden from all other accounts (enforced server-side) — ideal for personal errands, surprise gifts, or personal items.
- **🍽️ Weekly Meal Planner → 1-Click Shopping List**: Plan Mon–Sun Dinners & Lunches from a saved **Household Favourite Meals** library (with ingredient lists) and hit **🛒 Send Week to Shopping List** (or add a single recipe's ingredients) to populate the Shared Household Shopping List automatically without duplicates.
- **Home Assistant Native To-Do Sync**: Syncs the Shared Shopping List to `todo.housequest_shopping_list` in Home Assistant so voice assistants (*"Add milk to shopping list"*) add straight into HouseQuest.

![Shared & Private Shopping Lists with Quick Staples](docs/screenshots/29-shopping-staples.png)
![Weekly Meal Planner & Favourite Recipes](docs/screenshots/30-meal-planner.png)

---

### 📝 Fridge Post-It Notepad (Shared Fridge Board + 🔒 Private Notes)
- **🏠 Shared Household Fridge Board**: Stick colourful magnetic Post-It notes on a brushed-steel family fridge door for bin days, Wi-Fi codes, dinner plans, or quick reminders — readable and editable by everyone in the household (including Shared Kiosk logins).
- **🔒 Personal Private Notes**: Every individual user gets their own private Post-It board completely hidden from all other accounts (enforced server-side).
- **6 Pastel Post-It Colours, 10 Fridge Magnets & Pin-to-Top**: Pick colours (*Butter Yellow, Mint Green, Sky Blue, Blush Pink, Peach Orange, Lavender*), pick a magnet icon, pin critical notes to the top, and filter instantly by keyword or colour dot.

![Fridge Post-It Notepad — Shared & Private Boards](docs/screenshots/42-fridge-notes.png)

---

### 🎴 CrownCards-Style Pack Arena & 8 Selectable Foil Booster Styles
- **10 Pack Tiers (£0.80 → £1,000.00)**: *Poké Penny Rip (£0.80)*, *Starter Booster (£2)*, *Trainer Select (£5)*, *Gym Leader Rip (£12)*, *Elite Four Slab Pack (£25)*, *Master Ball Vault (£50)*, *Champion Gold Pack (£100)*, *Mythical Grail Box (£250)*, *Vintage WOTC Case (£500)*, and *Crown Sovereign Grail (£1,000)*.
- **Default Pack + 7 Selectable Theme Packs**: **⚡ Poké-Split Classic** is the default booster style, with 7 extra theme packs selectable anytime from Pack Arena (`🎨 Theme Packs`) or the Theme Picker — saved per user and carried consistently through the Pack Arena, 20-Pack Mystery Ring, and Foil Tear-Open stage:
  - 🔷 **Cyber-Hex Neon**, 📼 **1999 Comic Halftone**, 👑 **Art Deco Royal Vault**, 🌌 **Starfield Starmap**, 🇯🇵 **Japanese Manga Pop**, 🕹️ **8-Bit Pop Arcade**, and 🔥 **Tribal Elemental**.
- **Crisp Glossy Mylar Booster Packs**: Full unclipped serrated zig-zag foil edges, vertical fluted factory crimp ridges, smooth cylindrical gloss contours (zero wavy noise), crisp inline SVG vector patterns, and interactive dynamic light glare.
- **3D Spinning Pack Selector Carousel**: Drag, swipe, or click through all 10 booster packs in a focused 3D circular carousel with no clutter above the stage.
- **CrownCards Volatility Selector (`Normal` / `High` / `Ultra`)**: Pick your risk appetite across tiered value-capped pools (`tier:basic` → `tier:grail`) so lower packs stay balanced and chores always remain the core way to earn coins.
- **Collapsible Live Odds & Featured Cards**: Expand **📊 View Odds** for exact 6-band probability bars (`Floor` → `GRAIL`) and **💎 Featured Cards** to preview real Pokémon cards seeded inside each pack's pool across **22,137+ English Pokémon cards (165 sets / 23 eras)**.

![Pack Arena 3D Booster Carousel](docs/screenshots/03-pack-arena.png)
![8 Selectable Booster Pack Foil Styles](docs/screenshots/25-pack-styles.png)
![Pack Arena Live Odds & Featured Cards](docs/screenshots/04-pack-featured.png)

---

### 🌀 20-Pack 3D Mystery Ring, Foil Tear-Open & Tiered Reveal
- **3D Circular 20-Pack Mystery Ring**: When opening a pack (1× or 3×), drag anywhere to spin 20 identical sealed mystery packs in a full 360° 3D circle with inertial glide — or press **🎲 Lucky Pick** to let the wheel spin 2 full revolutions and pick for you.
- **Interactive Swipe-to-Tear Foil Pack**: Drag across (or click) the top crimped foil strip to peel open the booster with synthesized foil-tear & rarity chime audio.
- **Tiered Dramatic Reveal**: Reveal effects scale with card rating — from clean glides on Floor pulls up to violet screen shakes on Big Hits, golden supernova confetti on Chases, and prismatic rainbow strobe explosions on GRAILS.
- **Explicit `Sell` vs `Vault` Decision Flow**: Choose **💰 Sell** (instant 78%–86% buyback credit) or **💎 Vault** for every pulled card before closing.

![20-Pack 3D Mystery Ring](docs/screenshots/05-pack-3d-carousel.png)
![Interactive Foil Tear-Open Stage](docs/screenshots/06-pack-tear.png)
![Card Reveal with Sell and Vault Options](docs/screenshots/07-pack-reveal.png)

---

### 🎰 Casino (7 Games — Optional & Toggleable)
- **Run Alongside Pack Arena or Standalone**: Enable or disable the **🎰 Casino** independently per household in **Admin Studio → Accounts & Settings**.
- **7 Server-Side Casino Games** (all RNG, decks, and bomb maps stay strictly server-side):
  - **🃏 Blackjack (21)** — Hit, Stand, Double Down, dealer hits soft 17, 6:5 Blackjack.
  - **🎡 Roulette** — Large animated Double-Zero (`0`/`00`) wheel with spinning ring & orbiting ivory ball (Red/Black, Odd/Even, Low/High, Dozens, and Straight `#0–36`).
  - **🎰 777 Slots** — Classic one-armed bandit cabinet with chase marquee bulbs, click-or-drag pulling lever arm, and 3 staggered vertically rolling drum reels.
  - **💣 Mines (5×5 Grid)** — Choose `3`, `5`, `10`, or `15` bombs, reveal gems for rising multipliers, and Cash Out anytime.
  - **📍 Plinko Pyramid** — `8` or `12` rows × `Low / Medium / High` risk with live animated bouncing ball drop, peg flashes & trajectory.
  - **🃏 Hi-Lo Card Streak** — Chain Higher/Lower guesses and Cash Out anytime.
  - **🎫 Instant Scratch Cards** — `£0.50 Bronze`, `£1.00 Silver`, and `£2.00 Gold` interactive touch & mouse rub-to-scratch metallic foil tickets.
- **Economy Controls**: Configurable **Casino Difficulty** (`Standard`, `Balanced`, `Tough`), **Max Bet** cap (`£5.00` default), and **Daily Wager Limit** (`£25.00` default) so chores stay front and center. Lifetime Casino stats appear in **Household → 📊 Insights & Analytics**.

![Casino — Animated 38-Pocket Roulette Wheel & Ball](docs/screenshots/38-virtual-casino.png)
![Casino — Classic 777 One-Armed Bandit Slot Machine](docs/screenshots/41-classic-slots.png)
![Casino — Touch & Mouse Metallic Foil Scratch Cards](docs/screenshots/40-scratch-card.png)
![Admin Studio — Independent Pack Arena & Casino Toggles](docs/screenshots/39-admin-modes-casino.png)

---

### 🎁 TidyQuest-Style Real-Life Reward Shop & 🛡️ Day-Off Protection
- Spend chore coins or card sale profits on customizable real-life household rewards including **A Day Off (No Chores)**, **Pick A Takeaway**, **Movie Night Choice**, **Weekend Lie-In Pass**, **Breakfast in Bed**, and **2h Hobby / Gaming Pass**.
- **Choose When to Use**: When redeeming any reward, pick **Today**, **Tomorrow**, a **custom date**, or **Save Later** — and reschedule any pending pass at any time.
- **No-Chore / Day-Off Shield (`🛡️`)**: Rewards marked as a No-Chore / Day-Off Pass automatically **preserve the player's daily chore streak** across protected days (even multi-day breaks!) and **shield active Monthly Co-Op Household Goals** from failing on that day.
- Includes redemption notes, **Pending → Fulfilled / Refunded** Admin approval workflow, and full CRUD for custom household rewards.

![Household Reward Shop](docs/screenshots/08-reward-shop.png)
![Schedule Reward & Day Off Shield Modal](docs/screenshots/21-reward-schedule.png)

---

### 💎 Personal Card Vault, 📖 Set Binder (Pulldex) & 🔄 Card Trading / Gifting
- Collect **Raw**, **PSA 9**, **PSA 10**, and **BGS 10 Black Label** slabs with holographic foil shimmer and a full-screen card inspector.
- Filter by search, grade, or pull tier; **🔒 Lock** prized cards against accidental sale; bulk-sell Floor/Sub-Break pulls, duplicates, or cards under £2; and switch to **Household Showcase** to view the top pulls across the house.
- **📖 Lifetime Set Binder (Pulldex)**: Permanently tracks every unique Pokémon card you've ever pulled across all 165 sets (even if you later sell it back to keep ripping!), showing set completion progress bars and interactive pulled vs. silhouette binder slots.
- **🔥 Vault Card "Trade-Up Forge"**: Sacrifice **5 unlocked duplicate Vault cards** into the forge to craft **1 mystery Pokémon card** with exciting rare **1.5×–4.5× Upgrade** & graded **PSA 9 / PSA 10** hits.
- **🔄 Player-to-Player Card Trading & Gifting**: Propose card-for-card trades (with optional coin sweeteners) or send **🎁 Free Gifts** directly to another household member's Vault — atomic swaps with zero economy inflation.

![Card Vault](docs/screenshots/09-vault.png)
![Vault Trade-Up Forge](docs/screenshots/32-vault-forge.png)

---

### 🎡 Daily Prize Wheel, 🐾 Growing House Mascot, 🎲 Monthly Quest Trail & Badges
- **🐾 Growing House Mascot (Pokémon Partner Evolution)**: Pick a household starter line (*Electric*, *Flame*, *Sprout*, *Tide*, or *Starlight*) that evolves from Egg → Final Evolution as everyone completes chores, with live mood reactions to House Cleanliness.
- **🎲 Monthly Pokémon Region Quest Trail**: Co-op 24-space board game rotating across *Kanto Indigo Trail*, *Johto Silver Path*, *Hoenn Emerald Coast*, and *Sinnoh Mt. Coronet* — every 2 completed chores/quests earn a Dice Roll (1–6) toward shared coin chests, 80p starter pack vouchers, tailwind boosts, and the monthly League Finish trophy.
- **Daily Prize Wheel** (unlocks Lv 2, upgrades at Lv 6, 12 & 20): Clean 8-slice high-contrast wheel with casino-weighted odds skewed toward modest coins, XP, and low-tier 80p packs.
- **Daily Free Starter Packs**: Leveling up unlocks *more* low-tier £0.80 Poké Penny packs per day (`1×` at Lv 3 → `2×` at Lv 6 → `3×` at Lv 12 → `4×` at Lv 20 → `5×` at Lv 30) — fun daily rips without flooding the economy.
- **Repeatable Weekly Goals & Lifetime Badges**: Unlock small coin bonuses (e.g. *Weekly Ripper*: open 10 packs this week for `+£0.50`) and **equip any unlocked badge next to your name** across the Topbar, Leaderboard, Totals table, and Household Log.

![Growing House Mascot & Monthly Pokémon Region Quest Trail](docs/screenshots/31-mascot-quest-trail.png)
![Daily Prize Wheel & Free Starter Packs](docs/screenshots/10-daily-wheel.png)
![Weekly Goals, Lifetime Badges & Level Milestones](docs/screenshots/11-badges-goals.png)

---

### 🏆 Household Leaderboard, Lifetime Totals, Complete Log & Player Vaults
- **Combined Household Banner & Lifetime Player Ledger**: Track every player's Chores Done, Packs Opened, Pack Spend (£), Total Card Value Pulled (£), Net Pack P&L, and Real-Life Rewards Bought.
- **Complete Filterable Household Log with 👏 Cheers, Notes & ↩️ Admin Undo**: Logs every chore (including optional `📝` completion notes), quest, forge, trail roll, pack bought, card pulled, whether each card was **Sold** or **Vaulted**, card trades, spins, reward redemptions, badge unlocks, and monthly goal outcomes — with 1-tap **👏 Cheers** for teammates and Admin **↩️ Undo** on chore/quest completions.
- **📊 Household Insights & Analytics**: 30-day per-player chore contribution bars, Mon–Sun busiest cleaning days chart, **Most Frequently Slipping Chores** tracker, and lifetime Pack Arena & Casino stats.
- **Player Vault Showcase**: Preview every member's top 3 pulls on the leaderboard and browse any player's full Card Vault right on the Household page.

![Household Leaderboard, Totals, Log & Vault Showcase](docs/screenshots/12-household.png)
![Household Insights & Slipping-Chore Analytics](docs/screenshots/33-insights-analytics.png)

---

### ⚙️ Admin Studio & Existing TidyQuest Importer
- **Pull Rates & Odds Editor**: Edit exact pull percentages and min/max value multipliers for `Normal`, `High`, and `Ultra` volatility modes live.
- **Packs & Custom Pull Pools**: Create custom packs, change prices/slab boosts, filter pools to specific eras/sets/value tiers, or search all 22,137+ Pokémon cards to pin custom chase pulls.
- **Editable Goals, Badges & Milestones**: Add, edit, enable/disable, or delete Monthly Co-Op Goal Pool templates, Weekly Goals, Lifetime Badges, and Level Progression Milestones (including daily pack counts & wheel tiers).
- **🔔 Native PWA Web Push, Telegram & Webhook Alerts + 🧹 House Cleanliness Reset + 💾 Backups**: Subscribe phones/browsers directly via zero-dependency **Native Web Push (RFC 8291 VAPID)**, or connect **Discord**, **Telegram Bot**, **ntfy**, **Pushover**, or **Home Assistant Webhooks** for **✅ Task Completed**, **⏰ Task Due Soon** (automated background checker), Monthly Pact breaks, Reward Redemptions, Chase/GRAIL pulls, Cheers, Approvals, and Card Trades — plus **🧹 House Cleanliness Reset** (100% Clean / 0% Dirty) and 1-click **Full JSON Backup & Restore**.
- **TidyQuest Setup Importer**: Migrate directly from an existing [TidyQuest](https://github.com/TidyQuest/TidyQuest) deployment by uploading either `tidyquest-backup.json` (`Settings → Export Data`) or a raw `tidyquest.db` SQLite database file.
- **Full Card Catalog Sync**: One-click sync across all English Pokémon TCG cards, sets, and eras directly from the public **[TCGdex API v2](https://tcgdex.dev/)** — no API key required.

![Admin Studio — Multi-Household Server Management](docs/screenshots/36-admin-households.png)
![Admin Studio — House Cleanliness Reset, Native Push, Telegram & Backups](docs/screenshots/37-admin-alerts-reset.png)
![Admin Studio — Pull Rates & Odds](docs/screenshots/13-admin-studio.png)

---

### 🎨 8 Built-In Themes (General & Pokémon)
Switch themes anytime from the top bar (`🎨 Theme`), mobile side drawer, or login screen — saved automatically to each user's account profile across devices, with high-contrast semantic palettes so every card, badge, table, and button stays crystal-clear in both Light and Dark modes:
- **General Themes**: 🌑 **Vault Obsidian** (Dark), ☀️ **Clean Daylight** (Light), 🌿 **Cozy Mint** (Soft Sage Light), 🧛 **Midnight Dracula** (Twilight Dark)
- **Pokémon Themes**: 🔥 **Charizard Inferno** (Volcanic Fire Dark), ⚡ **Pikachu Volt** (Electric Light), 🌙 **Umbreon Moonlit** (Obsidian & Ring Gold Dark), 👻 **Gengar Shadow** (Phantom Violet Dark)

![Theme Picker Modal](docs/screenshots/16-theme-picker.png)
![Clean Daylight Light Theme](docs/screenshots/17-theme-daylight.png)
![Charizard Inferno Pokémon Theme](docs/screenshots/18-theme-charizard.png)
![Pikachu Volt Pokémon Light Theme](docs/screenshots/19-theme-pikachu.png)

---

### 📱 Mobile-First Installable PWA & Slide-Out Side Drawer
- **Installable PWA (`manifest.json` + App Icon + Service Worker)**: Tap **"Add to Home Screen"** on iOS/Android or Install in Chrome to run HouseQuest full-screen like a native app.
- Zero horizontal overflow across every screen, compact 3D Pack Arena focused on the booster pack, and a slide-out side drawer (`☰`) displaying all sections, streak, Level/XP bar, and account actions.

<p align="center">
  <img src="docs/screenshots/28-mobile-quests-accordions.png" alt="Mobile Smart Room Accordions" width="270" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/14-mobile-pack-arena.png" alt="Mobile Pack Arena" width="270" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/15-mobile-drawer.png" alt="Mobile Side Drawer" width="270" />
</p>

---

### 🏠 Home Assistant Integration (HACS-Ready)
Control your entire household from Home Assistant with the built-in **`custom_components/housequest`** integration — **no switching accounts or logging in**:
- **Pick Who Completed the Task**: Use `select.housequest_active_player` (and optional `select.housequest_split_partner` for 50/50 splits + `text.housequest_completion_note`) right on your Home Assistant dashboard, then tap any chore or quest button to award coins, XP, streaks, and log completion notes directly to that person's HouseQuest account.
- **Live Entities**:
  - **Sensors**: House Cleanliness (`%`), Critical Tasks count, Pending Quests, Monthly Co-Op Goals, Latest Activity (with `note`), per-Room HP (`%`), and per-Player GBP Balance (with Level, XP, Streak & Vault Value attributes).
  - **Binary Sensors**: `Holiday Mode` and `Critical Chores Alert` (great for push notifications or smart light reminders).
  - **Buttons & Services**: One-tap button entity per chore & quest, plus `housequest.complete_chore`, `housequest.complete_quest`, `housequest.start_holiday`, and `housequest.end_holiday` services for automations, NFC tags, Zigbee buttons, or Assist voice commands.
  - **Optional Embedded Pack Ripper**: Embed your HouseQuest URL directly in a Home Assistant Webpage card or Sidebar Panel.
- **Quick Setup**:
  1. In **HouseQuest → Admin Studio → 🏠 Home Assistant**, click **🔑 Generate Home Assistant API Key**.
  2. In Home Assistant, install via **HACS → Custom Repositories** (add this repo as an *Integration*) or copy [`custom_components/housequest`](custom_components/housequest) into `config/custom_components/housequest`, then restart HA.
  3. Go to **Settings → Devices & Services → + Add Integration → HouseQuest** and enter your Server URL & API Key.

---

## 🚀 Quick Start

### Local (Zero External Dependencies)
Requires **Node.js 22.5+** (uses Node's built-in `node:sqlite` — no `npm install` needed):

```bash
node server.js
```

Open **http://localhost:3000** (or your LAN IP printed in the console from your phone).

- **Default starter accounts** (fresh database): `admin` (Admin) and `player2` (Member), starter password `housequest` — you'll be prompted to change it right after signing in, or import your existing TidyQuest setup in **Admin Studio → Import TidyQuest**.

### Docker Compose (Pre-Built Multi-Arch Image — Auto-Updates Ready)

Pre-built `linux/amd64` and `linux/arm64` images are automatically built and published to GitHub Container Registry (`ghcr.io/stewling/housequest:latest`) on every push to `main`:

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
    labels:
      - "com.centurylinklabs.watchtower.enable=true"
```

```bash
docker compose up -d
```

To update manually anytime (or let **Watchtower** / **Diun** / **Portainer** update automatically):

```bash
docker compose pull && docker compose up -d
```

All household data, vaults, logs, and synced Pokémon cards persist in `./data/housequest.db` (plus `./data/households/<slug>.db` for additional households).

### 🔒 Exposing Behind an HTTPS Reverse Proxy (Friends & Family)

HouseQuest is designed to run safely behind Nginx Proxy Manager, Caddy, Traefik, or Cloudflare Tunnel:
- **Automatic HTTPS Hardening**: When your reverse proxy forwards `X-Forwarded-Proto: https`, HouseQuest automatically attaches `; Secure` to all `HttpOnly; SameSite=Lax` session cookies and emits `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: same-origin`, and `Permissions-Policy`.
- **Before going public, check the built-in 🔒 Security Checklist in Admin Studio → Accounts & Settings**:
  1. **Change every default `housequest` password** across every account and every household.
  2. **Keep Self-Registration OFF** (default on new installs) — create family/friend accounts or new households as Admin so strangers cannot sign up and view your household or holiday dates.
  3. **Forward Real Client IPs**: Ensure your proxy passes `X-Forwarded-For` and `X-Forwarded-Proto` so brute-force login, registration, and Home Assistant API rate limits track each visitor individually.
  4. **Bind Locally (Optional)**: If your reverse proxy runs on the same host, bind Docker to loopback (`"127.0.0.1:3000:3000"`) so port 3000 isn't directly reachable without TLS.
  5. **Home Assistant Iframe**: If embedding HouseQuest in a cross-origin Home Assistant Lovelace iframe, set `ALLOW_IFRAME=1` in your container environment.

---

## 🧱 Tech Stack

- **Backend**: Node.js (`node:http`, `node:sqlite`, `node:crypto`), zero external runtime dependencies.
- **Database**: SQLite (WAL mode) with indexed 22,000+ Pokémon card catalog.
- **Frontend**: Responsive vanilla HTML / CSS / JavaScript SPA with 3D CSS transforms, crisp inline SVG vector booster pack themes, interactive Emoji & Mini-Calendar pickers, SVG prize wheel, and synthesized Web Audio sound effects.

---

## 🙏 Credits & Inspiration

- **[TidyQuest](https://github.com/TidyQuest/TidyQuest)** — HouseQuest is based on TidyQuest's household chore RPG concept, decaying room health bars, separate account logins, real-life reward shop, and backup structure.
- **[TCGdex](https://tcgdex.dev/)** — Open, key-free Pokémon TCG API v2 powering the full card catalog, expansion metadata, and high-resolution card artwork.
- **[CrownCards](https://www.crowncards.com/)** — Pack-tier progression, volatility modes, value-band odds, and pack-carousel ripping inspiration.
