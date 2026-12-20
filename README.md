# Breadbox

![Breadbox: every electronics part you own, on one cozy breadboard](docs/images/hero.png)

A cozy Android app for keeping track of your electronics parts: microcontrollers, displays, sensors, motors, passives, all of it.

**[⬇ Download the latest APK](https://github.com/eitanb4u/breadbox/releases/latest)** · Android 7.0+ · free and open source

- **Snap a photo, get the part.** An AI of your choice (DeepSeek, Claude, OpenAI, Gemini, or any OpenAI‑compatible API) identifies the part, suggests the name, category and specs, and you edit before saving.
- **Projects that reserve parts.** Link parts to projects. Ideas reserve nothing; *Building* and *Finished* projects reserve their parts, so you always see what's really free.
- **Brainstorm with your AI.** Your inventory lives in your own Supabase database, so Claude, Codex or Gemini can read it (and update it) through Supabase's official MCP connector: *"check our parts inventory on Supabase and suggest a weekend project"*.
- **Everything is undoable.** Every change, from the app or from an AI, is recorded in History and can be undone.
- English and Hebrew (right‑to‑left).

Your data is yours: it lives in **your own free Supabase project**. The app has no server and the author can't see anything.

<p align="center">
  <img src="docs/images/shot-scan.png" width="19%" alt="Scan a part: the AI fills in name, category and specs">
  <img src="docs/images/shot-parts.png" width="19%" alt="Parts list with what's free and what's reserved">
  <img src="docs/images/shot-project.png" width="19%" alt="A project reserving its parts">
  <img src="docs/images/shot-ai.png" width="19%" alt="An AI chat suggesting a project from your inventory">
  <img src="docs/images/shot-hebrew.png" width="19%" alt="The app in Hebrew, right to left">
</p>

<p align="center">
  <a href="docs/media/breadbox-ad.mp4"><img src="docs/media/breadbox-ad-preview.gif" width="240" alt="20-second Breadbox video"></a><br>
  <sub>▶ <a href="docs/media/breadbox-ad.mp4">Watch the 20-second video (MP4)</a></sub>
</p>

<sub>Pictures show sample parts. They are drawn from the app's own design (colors, fonts, icons, layout); `npm run promo:images` and `npm run promo:video` rebuild them.</sub>

## Install

1. Download the latest `breadbox-vX.Y.Z.apk` from [Releases](https://github.com/eitanb4u/breadbox/releases).
2. Open it on your Android phone and allow installing from your browser/files app when asked.

## Set up (about 5 minutes)

The app walks you through this, but here it is in full:

1. **Create a Supabase project.** Sign up at [supabase.com](https://supabase.com) (the free plan is plenty) and create a new project. Any name works; pick the region closest to you. Save the database password somewhere safe (the app never needs it).
2. **Optional: skip the confirmation email.** In *Authentication → Sign In / Providers → Email*, turn off **Confirm email** and save. Leave **Enable Email provider** and **Allow new users to sign up** *on*: the app needs them to create your account.
3. **Create the Breadbox tables.** In your project open **SQL Editor → New query**, paste the whole of [`supabase/setup.sql`](supabase/setup.sql) (the app can also copy it for you), and press **Run**. Supabase warns that the query has *destructive operations*: that's expected (it only replaces its own old rules), press **Run query**. You should see *Success. No rows returned*. It's safe to run again later; that's also how you upgrade.
4. **Connect the app.** In Supabase press the **Connect** button at the top (or open **Project Settings → API Keys**) and copy the **Project URL** (`https://….supabase.co`) and the **publishable key** (`sb_publishable_…`) into the app. Never use the secret key.
5. **Pick an AI** for photo recognition and paste its API key (you can skip this and do it later in Settings). Keys are stored encrypted on your phone only and are sent only to that provider.
6. **Lock your database.** Create the one account that can open it (password at least 8 characters). After that first account, the setup script blocks any further sign‑ups, so use an email and password you'll remember.

| Provider | Where to get a key | Default model |
| --- | --- | --- |
| DeepSeek | [platform.deepseek.com](https://platform.deepseek.com/api_keys) | `deepseek-flash` |
| Claude | [platform.claude.com](https://platform.claude.com/settings/keys) | `claude-opus-5-5` |
| OpenAI | [platform.openai.com](https://platform.openai.com/api-keys) | `gpt-6-luna` |
| Gemini | [aistudio.google.com](https://aistudio.google.com/apikey) | `gemini-3.5-flash-lite` |
| Custom | any OpenAI‑compatible `/chat/completions` endpoint whose model accepts images | — |

You can change the model name in Settings at any time.

### Troubleshooting setup

- **The SQL Editor keeps saying "running" for minutes.** The script normally finishes in seconds; sometimes the editor page just doesn't update. Open a new query tab and run this check:

  ```sql
  select
    (select count(*) from information_schema.tables where table_schema = 'public'
       and table_name in ('breadbox_meta','categories','parts','projects','project_parts','change_log')) as tables_6,
    (select value from public.breadbox_meta where key = 'schema_version') as schema_version,
    (select count(*) from storage.buckets where id = 'part-photos') as photo_bucket_1,
    (select count(*) from pg_trigger where tgname = 'bb_single_owner') as owner_lock_1;
  ```

  `6, 1, 1, 1` means everything is in place. An error like *relation does not exist* means it didn't run: refresh the page and run the script again (it runs all-or-nothing, so a failed run leaves nothing half done).
- **"Email signups are disabled" / "Signups not allowed".** In *Authentication → Sign In / Providers*, turn on **Allow new users to sign up**, and under **Email** turn on **Enable Email provider**. Save and try again.
- **"This database already has its owner account".** The database already has its one account. Use **I already have an account** and sign in with it.
- **The app can't connect.** Check that you copied the *Project URL* (not the dashboard address) and the *publishable* key, and that the project isn't paused.

## Brainstorm with your AI chat

In the app open **Settings → Connect your AI chat**: it shows these snippets with your project reference already filled in and a copy button.

The connector URL is:

```
https://mcp.supabase.com/mcp?project_ref=YOUR_PROJECT_REF&features=database,docs
```

- **Claude (desktop or claude.ai):** Settings → Connectors → Add custom connector → paste the URL → sign in to Supabase.
- **Claude Code:** `claude mcp add --transport http supabase "<url>"`, then `/mcp` → supabase → Authenticate.
- **Codex CLI:** `codex mcp add supabase --url "<url>"`, then `codex mcp login supabase`.
- **Gemini CLI:** `gemini mcp add -t http supabase "<url>"`, then `/mcp auth supabase` inside Gemini.

Then tell the AI the house rules (also stored in your database as `breadbox_meta.ai_guide`):

> You can use my Breadbox parts inventory through the Supabase MCP connector. Before anything else, run `select value from breadbox_meta where key = 'ai_guide';` and follow those rules.

Add `&read_only=true` to the URL if you only want your AI to look, never change.

## How reservations work

| Project stage | Reserves its parts? |
| --- | --- |
| Idea | No — ideas just show what's missing |
| Building | Yes |
| Finished | Yes |
| Finished + **soldered** | Yes, for good |

- A building/finished project can never reserve more than you own; the database itself refuses.
- Deleting a normal project **releases** its parts back to your box.
- Deleting a **soldered** project **subtracts** its parts from your inventory (they're gone into the build). The app shows exactly what will happen and asks first.

These rules live in the database (`supabase/setup.sql`), so they hold no matter who edits the data: the app, an AI through MCP, or you in the SQL editor.

## Backups and undo

- **History** (Parts tab → clock icon, or Settings) lists every change with who made it: *You*, *AI / SQL*, or *Undo*. **Undo last change** reverts a whole action; press again to go further back.
- **Export backup** in Settings saves one JSON file with all parts, projects and categories. **Import backup** adds or updates from such a file and never deletes anything.
- Supabase's free plan pauses projects after a week without activity; open the Supabase dashboard and press *Restore* if that happens. Your data is kept.

## Development

Built with Expo SDK 58 (React Native, Expo Router, Reanimated), Supabase, TanStack Query and i18next.

```bash
npm install
npm run check          # setup.sql embedded copy in sync + TypeScript + database rule tests
npm run android        # development build on a connected phone/emulator
npm run test:db        # database rule tests only (runs Postgres in-process via PGlite)
npm run embed-sql      # after editing supabase/setup.sql
node scripts/make-icons.mjs   # regenerate the app icons
```

**Building on Windows:** the native C++ build creates very long paths. Turn on long paths (admin PowerShell: `New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force`), install a newer CMake with `sdkmanager "cmake;4.1.2"` (its ninja understands long paths), and add `cmake.dir=C:/Users/<you>/AppData/Local/Android/Sdk/cmake/4.1.2` to `android/local.properties`.

Releases: publishing a GitHub release with a tag like `v1.2.0` makes GitHub Actions build a signed APK and attach it to the release (`.github/workflows/release-apk.yml`). Signing secrets: `BREADBOX_KEYSTORE_BASE64`, `BREADBOX_KEYSTORE_PASSWORD`, `BREADBOX_KEY_ALIAS`, `BREADBOX_KEY_PASSWORD`.

## License

[MIT](LICENSE) © 2026 Eitan (eitanb4u)
