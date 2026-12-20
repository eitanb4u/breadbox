# Breadbox — Product & Technical Spec

> Status: **v1.0.0** (approved 2026-12-14, tested on a phone 2026-12-20). Source of truth for v1. Update this file when a decision changes.

## 1. What Breadbox is

An Android app for makers to keep an inventory of their electronics parts (microcontrollers, displays, sensors, passives…).

1. Take a photo of a part → an AI provider of the user's choice identifies it → the user reviews/edits the result → the part is saved.
2. Parts can be linked to **projects**. Parts reserved by a project are not available for other projects.
3. The inventory lives in the user's **own Supabase project**, so the user's AI chat apps (Claude, Codex, Gemini…) can read and update it mid-conversation through Supabase's official MCP connector ("check our parts inventory on Supabase and suggest a project").

Public, open source (MIT), Android only, APK on GitHub Releases: `github.com/eitanb4u/breadbox`.

## 2. Principles

- **Bring your own everything.** Each user creates their own free Supabase project and their own AI API keys. The app's author runs no servers and never sees user data.
- **Rules live in the database.** The AI edits data with raw SQL through MCP, so every business rule (reservations, soldered projects, history) is enforced by Postgres triggers and constraints, not only by app code. The app and the AI see the same rules.
- **Nothing is lost silently.** Every change is recorded in a history table and can be undone from the app.
- **Bilingual.** English (LTR) and Hebrew (RTL). Default follows the phone language; switching restarts the app.
- **Cozy breadboard look**, light theme only, following the 20 UI/UX rules (section 9).

## 3. Users' setup (first launch wizard)

1. Create a free Supabase project (guided, with screenshots/links).
2. Run the Breadbox setup SQL in the Supabase SQL editor (copy button in the app; file in repo: `supabase/setup.sql`).
3. Paste the project URL and publishable (anon) key into the app.
4. Create a one-time account (email + password) **inside their own Supabase project**. This only locks their own database so the public key alone can't read or change it. It has nothing to do with the app's author. The setup script adds a database trigger that refuses every sign-up after this first account, so nobody else can register to their project (sign-ups must stay switched on in Supabase until that first account exists).
5. Choose an AI provider and paste an API key (stored encrypted on the phone only).
6. Optional: connect their AI chat app to Supabase MCP (guide with copy-paste config for Claude and Codex, scoped to their project with `project_ref`).

The session is remembered; they never log in again unless they sign out.

## 4. Data model (Postgres, in the user's Supabase)

Single-owner database: Row Level Security allows any **authenticated** user of that project (there is only one) and denies the anonymous role. No `user_id` columns — rows created by the AI through MCP must be visible to the app.

### `categories`
| column | type | notes |
|---|---|---|
| id | uuid pk | |
| key | text unique, null | built-in categories have a key (`microcontrollers`…) translated in the app; custom ones have null |
| name | text not null | display name (for custom ones; English fallback for built-ins) |
| color | text | jumper-wire color used in the UI |
| sort_order | int | |

Built-ins: Microcontrollers, Sensors, Displays, Motors & Drivers, Power, Passives, Modules, Connectors & Wires, Tools, Other.

### `parts`
| column | type | notes |
|---|---|---|
| id | uuid pk | |
| name | text not null | e.g. "ESP32-WROOM-32 DevKit" |
| category_id | uuid fk → categories | on delete set to "Other" |
| manufacturer | text | |
| model | text | part number |
| quantity | int not null ≥ 0 | total owned |
| specs | jsonb | ordered array: `[{"label":"Voltage","value":"3.3V"}]` |
| description | text | short, what it is / what it's good for |
| datasheet_url | text | only if the user confirms it (AI URLs may be wrong) |
| notes | text | |
| photo_path | text | path in Storage bucket `part-photos` |
| ai_provider, ai_model | text | which AI identified it |
| created_at, updated_at | timestamptz | |

### `projects`
| column | type | notes |
|---|---|---|
| id | uuid pk | |
| name | text not null | e.g. "BAYA" |
| description, notes | text | |
| status | text | `idea` · `building` · `finished` |
| soldered | bool default false | only allowed when status = `finished` |
| created_at, updated_at | timestamptz | |

### `project_parts`
| column | type | notes |
|---|---|---|
| project_id | uuid fk (cascade) | |
| part_id | uuid fk | |
| quantity | int > 0 | how many of that part the project uses |
| pk | (project_id, part_id) | |

### Reservation rules (enforced by triggers)
- **Reserved** quantity of a part = sum of `project_parts.quantity` over projects with status `building` or `finished`.
- **Available** = `quantity − reserved`. Can never go below 0: any insert/update that would over-reserve is rejected (e.g. moving an idea to `building` when parts are missing, lowering a part's quantity below what's reserved).
- `idea` projects can list parts (even ones you don't have enough of) but reserve nothing.
- **Deleting a project**:
  - not soldered → its parts are released (just disappear from `project_parts`);
  - soldered → its part quantities are **subtracted** from `parts.quantity` (they are gone for good), then the project is deleted. Implemented as a `BEFORE DELETE` trigger, so it behaves the same whether the app or the AI deletes it.
- A part that is reserved by a building/finished project cannot be deleted (error explains which project holds it). Links from `idea` projects are removed with the part.
- A part whose quantity reaches 0 stays in the list as "out of stock" (keeps its history and photo).

### `change_log` (history + undo)
Trigger on every table above: `id, tx_id, table_name, row_id, action, old_data jsonb, new_data jsonb, source, changed_at`.
- `tx_id` groups everything one action did (e.g. deleting a soldered project also subtracted 3 parts) → **one Undo reverts the whole action**.
- `source` = `app` when done by the signed-in app user, `ai` when done through MCP / SQL editor. The History screen shows "Changed by AI" badges.

### Views & helper functions (for the app *and* the AI)
- `inventory` view: each part with category, quantity, reserved, available, and the projects using it.
- `reserve_part(project, part, qty)`, `release_part(project, part)`, `set_project_status(project, status)`, `delete_project(project)`, `find_similar_parts(name, model)` (duplicate check with `pg_trgm`).
- `undo_change(tx_id)`.
- Every table/column/function has a `COMMENT` explaining its meaning and the rules above, so an AI connected through MCP understands the schema on its own. The README also has a short paste-able "instructions for your AI" snippet.

### Storage
Private bucket `part-photos`, authenticated access only. Photos are resized (longest side 1280 px) and compressed (JPEG ~200 KB) before upload.

### Backups
Supabase's free plan may not include backups (sources conflict). The app has **Export backup** (JSON of all tables, shared via Android share sheet) and **Import backup**.

## 5. AI photo recognition

- Providers: **DeepSeek** (default model `deepseek-flash`, vision via OpenAI-compatible `image_url`), **Claude**, **OpenAI**, **Gemini**, and **Custom** (any OpenAI-compatible base URL, e.g. OpenRouter or a local model). Model name editable per provider.
- One part per photo in v1 (multi-part photos later).
- The app sends the compressed photo + a fixed prompt that asks for JSON: name, category (one of the category keys), manufacturer, model, description, specs, confidence. Parsing is tolerant (accepts JSON inside code fences, blank-content retry, missing fields) — DeepSeek doesn't document JSON mode together with images.
- Result opens in an editable form. Before saving, the app runs `find_similar_parts`; if a match exists it offers **"+1 to existing part"** instead of a duplicate.
- API keys: encrypted on the device (expo-secure-store). Never sent anywhere but the chosen provider.

## 6. Screens (v1)

Bottom tabs with a big center **Scan** button (most frequent action):
1. **Parts** — searchable list/grid, category chips, "free / reserved / out of stock" indicators, tap → part detail (photo, specs, quantity stepper, which projects use it, edit, delete).
2. **Scan** — in-app camera (or pick from gallery) → "thinking" animation → editable result → save (part flies into the breadbox).
3. **Projects** — list grouped by status; project detail: parts list with quantities, add parts, change status, soldered toggle, delete (with clear warning showing what will be released vs subtracted).
4. **Settings** — AI provider & key, Supabase connection, language, history/undo, export/import backup, "connect your AI" guide, about.

## 7. Tech stack

- Expo SDK 58 (React Native 0.88), TypeScript, Expo Router. **Development build** (not Expo Go).
- `@supabase/supabase-js` 2.x; session stored with encrypted storage (SecureStore has a ~2 KB value limit, so: AES key in SecureStore, encrypted session in AsyncStorage — Supabase's documented pattern).
- `react-native-reanimated` 4 + `react-native-gesture-handler` + `expo-haptics` for motion and feedback.
- `expo-camera`, `expo-image-picker`, `expo-image-manipulator`, `expo-image`.
- `i18next` + `react-i18next` + `expo-localization`; RTL via `I18nManager.forceRTL` + app reload.
- Fonts with Hebrew + Latin: **Fredoka** (headings, rounded and cozy) and **Rubik** (body). Both OFL.
- Database migrations in `supabase/` as plain SQL (one `setup.sql` for users, numbered migrations for upgrades).
- Tests: Jest for app logic; SQL tests for the trigger rules (run against a local Postgres).

## 8. Release

- Package id `com.eitanb4u.breadbox`.
- GitHub Actions builds a signed release APK when a GitHub Release is published and attaches it. The signing keystore lives in GitHub Secrets; the owner keeps an offline backup (losing it means users can't update).
- Versioning: semver; DB schema version stored in the DB so the app can tell users when to run an upgrade SQL.

## 9. UI/UX rules (all 20 are requirements)

| Rule | How Breadbox applies it |
|---|---|
| Squash & stretch | Buttons and chips squash on press and spring back. |
| Anticipation | The Scan button winds up (dips) before the camera opens; the shutter compresses before firing. |
| Staging | One focal element per screen; dim the rest during scan/AI thinking. |
| Pose to pose | Screen transitions are designed key poses (list → detail morphs the card). |
| Follow through | Cards overshoot slightly and settle; jumper-wire decorations wiggle after movement. |
| Slow in & slow out | Easing on every movement; no linear motion. |
| Arcs | A saved part flies in an arc into the breadbox tab icon. |
| Secondary action | LEDs on the board blink while the AI thinks; quantity badge pops when it changes. |
| Snappy timing | Press feedback < 100 ms; most transitions 200–350 ms. |
| Exaggerated feedback | Save = haptic + bounce + LED flash; errors shake. |
| Solid drawing in 3D | Components have soft depth: bevels, shadows, pins that look physical. |
| Appeal | Warm cream breadboard, friendly rounded type, colorful jumper wires. |
| Fitts's law | Big Scan button in the thumb zone; primary actions at the bottom. |
| Bigger hit areas | Minimum 48 dp touch targets, hit slop on small icons. |
| Hick's law | Few choices per screen; advanced options tucked away. |
| Miller's law | Specs grouped; at most ~7 items per group / filter row. |
| Doherty threshold | Every action answers in < 400 ms (optimistic UI, skeletons, AI thinking animation). |
| Postel's law | Accept messy input (AI output, "10k", "10kΩ", "10 K"), output clean data. |
| Jakob's law | Standard Android patterns: bottom tabs, back gesture, share sheet. |
| Frequency of use | Scan and quantity +/- are one tap away; rare settings deeper. |

## 10. Later (not v1)
Multi-part photos · in-app AI chat · custom "safe" Breadbox MCP connector · dark mode · Play Store · iOS.
