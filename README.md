# Would Watch That

**Would Watch That** is a curated cinema and television discovery archive featuring an editorial Art Deco–inspired dark interface, precision multi-filter discovery, optional Gemini-grounded recommendations, an embedded trailer screening room, and a local personal watchlist.

**Live App:** [https://wouldwatchthattoo.pages.dev](https://wouldwatchthattoo.pages.dev)

---

## Features

- **Flagship Spotlight & Curated Shelves**
  - Swipeable hero spotlight carousel (touch swipe, arrow controls, progress bar, and keyboard navigation).
  - Four curated collections on the home screen: *Academy Award Prestige*, *Trending Feature Films*, *Acclaimed Drama & Limited Series*, and *Masterpieces of World Cinema*.
- **The Filter Studio (12 Filter Controls)**
  - **Format & Original Language**: Movies, TV Series, Miniseries, Anime, and Documentaries across 16 languages.
  - **Genres**: Multi-select genre pills with `AND` / `OR` matching logic.
  - **Separate IMDb & Letterboxd Filters**: Independent minimum IMDb (`/10`) and Letterboxd (`/5★`) presets and fine-tune sliders.
  - **Cast & Stars, Directors & Creators, Studios & Networks**: Autocomplete search, quick-select presets, tap-again deselection, and `AND` / `OR` logic toggles.
  - **Release Era & Year**, **Awards & Prestige**, **Max Runtime & Streaming Platforms**, **Cinema Moods & Vibes** (`AND` / `OR`), and **Discovery Tier, Age Certification & Watch Region** (`US`, `IN`, `GB`, `CA`, `AU`, `JP`).
  - Interactive active-filter chips (tap to remove) and sorting by Editorial Popularity, IMDb (High/Low, rated only), Letterboxd (High/Low, rated only), Release Date, or Title (`A → Z`).
- **Search & Optional AI Discovery**
  - Instant TMDB multi-search across films, series, and people.
  - Optional **AI** natural-language discovery and grounded IMDb/Letterboxd/awards verification powered by Google Gemini (`gemini-2.5-flash` with Google Search grounding) when a Gemini API key is configured in Studio Settings.
- **Title Dossier & Screening Room**
  - Detailed modal with backdrop banner, synopsis, director/creator and cast credits, runtime, IMDb/Letterboxd badges, prestige honors, and external IMDb/Letterboxd links.
  - Embedded **Screening Room** using `youtube-nocookie.com` with trailer variant selection.
- **Watchlist & Local Member Accounts**
  - Save titles to a per-user `localStorage` watchlist with *All Saved*, *To Watch*, and *Watched* filters, plus JSON export and import.
  - Optional local **Log In / Sign Up** accounts with salted SHA-256 password hashing via the browser Web Crypto API.
- **Studio Settings & Themes**
  - 3 dark surfaces (*Abyssal Carbon*, *Midnight Slate*, *Pure Obsidian*) paired with 5 formal accents (*Royal Gold*, *Silver Nitrate*, *Deep Teal*, *Oxblood Noir*, *Midnight Pine*).
  - Optional private TMDB v3 and Gemini API key overrides and 12-hour local metadata cache controls.
- **Keyboard Shortcuts**
  - `/` — Focus search (or open mobile search overlay)
  - `ArrowLeft` / `ArrowRight` — Step the Home Spotlight carousel
  - `Escape` — Close open filter panels, search overlay, modals, or settings drawer

---

## Mobile & Phone Compatibility

Designed mobile-first for phones across compact `360px–430px` viewports and tablets:

- **Responsive Phone Layouts**: Adaptive 2-column discovery grids and 2-column touch filter triggers (`<= 768px` and `<= 430px` breakpoints), slide-up mobile filter bottom sheets, a floating bottom navigation dock (*Home*, *Filters*, *Search*, *Watchlist*), and `env(safe-area-inset-*)` padding for notched screens.
- **Touch-Friendly Controls**: Enlarged tap targets, `touch-action: manipulation`, swipeable hero spotlight, and disabled sticky hover transforms on `(hover: none)` / `(pointer: coarse)` devices.
- **Virtual-Keyboard Viewport Stability**:
  - Uses `interactive-widget=overlays-content` in the viewport meta tag.
  - Locks a width-aware `--stable-vh` custom property (`initMobileKeyboardStability`) that only recalculates on width or orientation changes, preventing layout jumps when the soft keyboard opens.
  - Tracks `window.visualViewport` height/offset into `--kb-inset` to pad open bottom sheets and modals cleanly above the keyboard, pins/restores background scroll position across focus changes, and enforces `16px` input/select/textarea font sizing on touch devices to prevent iOS Safari auto-zoom.

---

## Tech Stack

- **Frontend**: Vanilla HTML5, CSS3 (custom properties, CSS Grid/Flexbox, safe-area & reduced-motion support), and ES6+ JavaScript (`index.html`, `config.js`, `api.js`, `app.js`, `style.css`) — no build step or framework dependencies.
- **APIs**: TMDB v3 REST API (built-in default key with optional private override) and optional Google Gemini API (`gemini-2.5-flash`).
- **Hosting**: Cloudflare Pages ([https://wouldwatchthattoo.pages.dev](https://wouldwatchthattoo.pages.dev)).

---

## Run Locally

No build tools or package installation required:

1. Clone the repository:
   ```bash
   git clone https://github.com/belikemustafa/WouldWatchThatToo.git
   cd WouldWatchThatToo
   ```
2. Open `index.html` directly in your browser, or serve the directory with any static HTTP server:
   ```bash
   python -m http.server 8000
   ```
   Then visit `http://localhost:8000`.