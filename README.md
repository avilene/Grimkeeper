# Grimkeeper

Discord-native storyteller assistant for Blood on the Clocktower.

## Architecture

```
Discord -> Adapter -> Engine -> Events -> Projections -> Persistence
```

- **apps/bot** — discordx adapter (slash commands)
- **apps/admin** — optional Next.js + Discord-OAuth admin UI for game/queue projections (see `apps/admin/README.md`)
- **packages/engine** — event-sourced game engine + character plugins
- **packages/database** — Prisma + SQLite event store

## Local development

1. Install dependencies:
   ```bash
   pnpm install
   ```

2. Copy environment variables:
   ```bash
   cp .env.example .env
   ```

3. Create a [Discord application](https://discord.com/developers/applications), add a bot, and set:
   - `DISCORD_TOKEN` — bot token
   - `DISCORD_CLIENT_ID` — application ID
   - optional access control:
     - `ADMIN_IDS` — comma-separated Discord user IDs allowed to use commands (all guilds)
     - After inviting the bot, run `/setup configure` in that server (Manage Server)

4. Push the database schema:
   ```bash
   pnpm db:push
   ```

5. Start the bot:
   ```bash
   pnpm dev
   ```

6. Invite the bot to your server with the `applications.commands` scope.

If `ADMIN_IDS` is empty and the guild has no configured allowlist, everyone in that guild can use bot commands.

## Commands

Player day play uses top-level slash commands. Storytellers also use top-level commands (`/setup-town`, `/add-kib`, `/archive`, …); `/st do` remains an autocomplete fallback. Nested `/st …` shortcuts still work. Guides: **`/game help`**, **`/st help`** (optional `search:`).

| Command | Description |
|---------|-------------|
| `/setup show` / `configure` / `clear` | Per-server roles + archive category (Manage Server) |
| `/game setup` | Create a game with existing ST / player / kib roles |
| `/game setup-ids` | Same as setup, using copied role IDs if Discord’s role picker fails |
| `/game help` | Player command guide (`search:` filters by name/description) |
| `/nominate` | Nominate a player |
| `/defend` | Add defense on an open nomination against you |
| `/vote` | Vote on an open nomination |
| `/roster` | Show seat order and alive/dead |
| `/role` | Look up a BotC character (`name:` fuzzy search) |
| `/setup-town` | Set roster + seats from ordered @mentions |
| `/broadcast` | Send the same message to every player ST thread (from kib) |
| `/end` | End the game (strip roles, open kib for post-game chat) |
| `/archive` | Open town/kib for reading and lock all channels/threads read-only (`channel_name:` optional rename) |
| `/st do` | Autocomplete ST actions (fallback for the full catalog) |
| `/panel` | Pin/refresh kib control panel |
| `/add-kib` | Assign kib role (+ thread access when kib is a thread) |
| `/st help` | Storyteller command guide (`search:` filters by name/description) |
| `/st guide setup` / `day` / `night` | Phase checklists |
| `/reminder` / `/listreminders` / `/clearreminders` | Reminder shortcuts (`/reminder` = batch offsets) |
| `/st reminder schedule` / `/st reminder batch` | Nested reminder commands (same as shortcuts where aliased) |

### Sushi Buffet draft

Optional role-draft mode (like [Grim Bits Draft Buffet](https://grimbits.com/draft-buffet/)):

1. `/game setup` → `/setup-town` as usual
2. Open the admin game page → **Sushi Buffet Draft** — toggle roles off (all on by default), set recycle option, save
3. `/buffet-start` — offers go to player ST threads in random order; players pick (or mulligan 3→2→1)
4. When complete, roles are assigned; continue with `/next-phase` as usual

Also: `/buffet-status`, `/buffet-cancel`, `/buffet-configure` (`recycle:` true/false).

**Setup rules applied automatically during the draft:**

- Outsider-count roles (Baron, Fang Gu, Vigormortis, Balloonist, Godfather) adjust remaining outsider/townsfolk slots when picked
- **Drunk** / **Lunatic** / **Marionette** are never offered as pick buttons. Lunatic and Marionette are **off by default** in the admin pool.
- **Hermit** is a normal pickable outsider (with −0/−1 outsider setup when drafted).
- **Lunatic**: enable in admin, then ST pre-assign with `/buffet-assign-lunatic player:@…` (before or during the draft; they get demon choices). You can also set Lunatic on a player in the admin roles table before buffet-start — the draft will respect it.
- **Drunk** is ST-assigned when outsider mods need it: `/buffet-assign-drunk player:@…` (unpicked players get townsfolk choices; already-picked Townsfolk can be converted).
- **Lil' Monsta** can be picked, then the same player immediately chooses which Minion they are (Lil' Monsta isn't a player)
- **Summoner** enabled in the pool → no Demon in the bag from the start (demon slots become townsfolk)

**Dev shortcut (`DEV_MODE=true`):** `/dev bot-game` seats 8 fake players (optional real `@mentions`) and opens town threads in one step. Add `buffet:true` to start a buffet draft — offers appear in each player's ST thread (ST picks for bots).

## Deploy to Railway

1. Connect this repo to [Railway](https://railway.app).
2. Set environment variables:
   - `DISCORD_TOKEN`
   - `DISCORD_CLIENT_ID`
   - `DATABASE_URL=file:/app/data/grimkeeper.db`
3. Attach a persistent volume mounted at `/app/data`.
4. Deploy using the included `Dockerfile` and `railway.toml`.

On first deploy, run `pnpm db:push` against the mounted database (Railway one-off command or local exec into the container).

## Docker Compose

```bash
cp .env.example .env
docker compose up --build
```

Mount a volume at `/app/data` for SQLite persistence (configured in `docker-compose.yml`).

### Admin UI on the droplet

Enable the `admin` compose profile (separate `Grimkeeper-admin` image + shared SQLite volume). Full steps: [`apps/admin/README.md`](apps/admin/README.md#production-droplet).

```bash
# In .env on the droplet:
# COMPOSE_PROFILES=admin
# ADMIN_IMAGE=ghcr.io/YOUR_GITHUB_USER/Grimkeeper-admin:latest  # optional; derived from GRIMKEEPER_IMAGE
# DISCORD_CLIENT_SECRET=...
# ADMIN_SESSION_SECRET=...
# ADMIN_OAUTH_CALLBACK_URL=https://admin.example.com/api/auth/callback/discord
# ADMIN_IDS=your_discord_user_id
#
# HTTPS (Caddy): COMPOSE_PROFILES=admin,proxy + ADMIN_DOMAIN=admin.example.com
# (A record → droplet; open ports 80/443 — see apps/admin/README.md)

pnpm docker:redeploy
```

## Grafana Cloud Logs (Free Tier)

This repository includes a `promtail` service that ships container logs to Grafana Cloud Loki.

1. Create a free Grafana Cloud account and Loki stack.
2. Get the **Loki push URL and User** (not the stack/datasource name):
   - In Grafana: **Connections** → **Data sources** → your **Loki** source → **Send logs**
   - Copy **URL** → `GRAFANA_CLOUD_LOKI_URL` (must end with `/loki/api/v1/push`)
   - Copy **User** → `GRAFANA_CLOUD_LOKI_USERNAME` (usually a **numeric** ID like `1265432`, **not** `grafanacloud-…-logs`)
3. Create an **Access Policy token** with `logs:write`:
   - At [grafana.com](https://grafana.com): **Security** → **Access Policies** → create policy scoped to your stack with **logs:write**
   - Create a token on that policy (starts with `glc_`) → `GRAFANA_CLOUD_LOKI_API_KEY`
   - Do **not** use a Grafana Service Account token or stack API key here — Promtail needs basic auth with the Loki User + access policy token.
4. Set all three in `.env`, then redeploy:
   ```bash
   sh scripts/docker.sh redeploy
   ```
5. Verify auth (on the server, substitute your values):
   ```bash
   curl -u 'USER:glc_...' -H 'Content-Type: application/json' \
     -X POST 'https://logs-prod-XXX.grafana.net/loki/api/v1/push' \
     --data-raw '{"streams":[{"stream":{"app":"test"},"values":[["'$(date +%s)000000000'","hello"]]}]}'
   ```
   A silent `200` or empty body means success; `401` means wrong User or token.
6. In Grafana **Explore**, query:
   ```
   {job="grimkeeper-bot"}
   ```

   Bot logs are JSON. After redeploying Promtail, filter by extracted labels:
   ```
   {job="grimkeeper-bot", msg="game.event"}
   {job="grimkeeper-bot", level="error"}
   ```

   For fields not promoted to labels (e.g. `event`, `gameId`, `phase`), parse in the query:
   ```
   {job="grimkeeper-bot", msg="game.event"} | json | event="NightStarted"
   {job="grimkeeper-bot"} | json | gameId="<uuid>"
   ```

   Third-party output (discordx boot, Prisma, Node warnings) is normalized as JSON with `msg` values like `external`, `prisma`, or `node.warning`:
   ```
   {job="grimkeeper-bot", msg="external"}
   {job="grimkeeper-bot", msg="prisma"}
   ```

   Seeing the raw JSON in the log line column is normal — use **| json** or the label filters above to search by field.

## Roadmap

- Event-sourced game engine
- discordx adapter
- Prisma + SQLite
- Replay & Grim Reveal
- Character plugins
