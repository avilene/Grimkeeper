import { MessageFlags } from "discord.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getActiveGameForVenue, getGameEvents, listActiveGamesForGuild, listEngineStorytellerGameIds } = vi.hoisted(() => ({
  getActiveGameForVenue: vi.fn(async () => null),
  getGameEvents: vi.fn(async () => []),
  listActiveGamesForGuild: vi.fn(async () => [] as Array<{ id: string; stRoleId: string | null }>),
  listEngineStorytellerGameIds: vi.fn(async () => [] as string[]),
}));

vi.mock("@grimkeeper/database", () => ({
  appendGameEvent: vi.fn(),
  getActiveGameForChannel: vi.fn(),
  getActiveGameForVenue,
  getGameForChannelIncludingEnded: vi.fn(),
  getGuildSettings: vi.fn(async () => null),
  getGameEvents,
  listActiveGamesForGuild,
  listEngineStorytellerGameIds,
  listGameWhispers: vi.fn(),
  prisma: {},
  resolveArchiveCategoryId: vi.fn(),
  syncGameProjectionFromEngine: vi.fn(),
}));

vi.mock("../error-reporter.js", () => ({
  reportError: vi.fn(async () => undefined),
}));

import { isActiveGameStoryteller, requireCommandAccess } from "./command-context.js";

const originalAdminIds = process.env.ADMIN_IDS;
const originalAllowedRoleIds = process.env.ALLOWED_ROLE_IDS;

function restrictedAllowlist() {
  process.env.ADMIN_IDS = "admin-1";
  process.env.ALLOWED_ROLE_IDS = "global-allowed";
}

afterEach(() => {
  if (originalAdminIds === undefined) delete process.env.ADMIN_IDS;
  else process.env.ADMIN_IDS = originalAdminIds;
  if (originalAllowedRoleIds === undefined) delete process.env.ALLOWED_ROLE_IDS;
  else process.env.ALLOWED_ROLE_IDS = originalAllowedRoleIds;
});

beforeEach(() => {
  getActiveGameForVenue.mockReset();
  getGameEvents.mockReset();
  listActiveGamesForGuild.mockReset();
  listEngineStorytellerGameIds.mockReset();
  getActiveGameForVenue.mockResolvedValue(null);
  getGameEvents.mockResolvedValue([]);
  listActiveGamesForGuild.mockResolvedValue([]);
  listEngineStorytellerGameIds.mockResolvedValue([]);
});

function interaction(overrides: Record<string, unknown> = {}) {
  return {
    guildId: "g1",
    channelId: "town",
    user: { id: "st-user" },
    member: { roles: ["town-st"] },
    guild: {
      id: "g1",
      members: { fetch: vi.fn(), cache: { get: () => undefined } },
      channels: { fetch: vi.fn(async () => null) },
    },
    deferred: false,
    replied: false,
    reply: vi.fn(async () => undefined),
    followUp: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe("requireCommandAccess", () => {
  it("allows an Administrator of the invoking guild", async () => {
    delete process.env.ADMIN_IDS;
    delete process.env.ALLOWED_ROLE_IDS;
    const ix = interaction({ member: { roles: [], permissions: "8" } });

    await expect(requireCommandAccess(ix as never)).resolves.toBe(true);
  });

  it("denies a storyteller from another guild when no explicit allowlist is configured", async () => {
    delete process.env.ADMIN_IDS;
    delete process.env.ALLOWED_ROLE_IDS;
    getActiveGameForVenue.mockResolvedValue(
      { id: "game-in-g2", stRoleId: "g2-st" } as never,
    );
    const ix = interaction({
      guildId: "g2",
      guild: {
        id: "g2",
        members: { fetch: vi.fn(), cache: { get: () => undefined } },
        channels: { fetch: vi.fn(async () => null) },
      },
      member: { roles: ["g1-st"] },
    });

    await expect(requireCommandAccess(ix as never)).resolves.toBe(false);
    expect(ix.reply).toHaveBeenCalledWith({
      content: expect.stringContaining("storyteller commands"),
      flags: MessageFlags.Ephemeral,
    });
    expect(getActiveGameForVenue).toHaveBeenCalledWith("g2", "town");
  });

  it("denies an ST of another game in the same guild", async () => {
    delete process.env.ADMIN_IDS;
    delete process.env.ALLOWED_ROLE_IDS;
    getActiveGameForVenue.mockResolvedValue(
      { id: "game-in-this-channel", stRoleId: "channel-st" } as never,
    );
    const ix = interaction({ member: { roles: ["other-game-st"] } });

    await expect(requireCommandAccess(ix as never)).resolves.toBe(false);
    expect(ix.reply).toHaveBeenCalledWith({
      content: expect.stringContaining("storyteller commands"),
      flags: MessageFlags.Ephemeral,
    });
  });

  it("allows holders of the ST role passed to /game setup even when they are not on the global allowlist", async () => {
    restrictedAllowlist();
    const ix = interaction();
    await expect(requireCommandAccess(ix as never, { extraRoleIds: ["town-st"] })).resolves.toBe(
      true,
    );
    expect(ix.reply).not.toHaveBeenCalled();
  });

  it("allows ST-role holders of an active game in this guild", async () => {
    restrictedAllowlist();
    getActiveGameForVenue.mockResolvedValue({ id: "game-1", stRoleId: "town-st" } as never);
    const ix = interaction();
    await expect(requireCommandAccess(ix as never)).resolves.toBe(true);
    expect(ix.reply).not.toHaveBeenCalled();
  });

  it("denies users with neither allowlist nor ST access", async () => {
    restrictedAllowlist();
    const ix = interaction({ member: { roles: ["player"] } });
    await expect(requireCommandAccess(ix as never, { extraRoleIds: ["town-st"] })).resolves.toBe(
      false,
    );
    expect(ix.reply).toHaveBeenCalledWith({
      content: expect.stringContaining("storyteller commands"),
      flags: MessageFlags.Ephemeral,
    });
  });
});

describe("isActiveGameStoryteller", () => {
  it("matches the game ST role from the interaction payload", async () => {
    listActiveGamesForGuild.mockResolvedValue([{ id: "game-1", stRoleId: "town-st" }]);
    await expect(isActiveGameStoryteller(interaction() as never)).resolves.toBe(true);
    expect(listEngineStorytellerGameIds).not.toHaveBeenCalled();
  });

  it("matches engine storytellers when they do not hold the Discord ST role", async () => {
    listActiveGamesForGuild.mockResolvedValue([{ id: "game-1", stRoleId: "town-st" }]);
    listEngineStorytellerGameIds.mockResolvedValue(["game-1"]);
    await expect(
      isActiveGameStoryteller(interaction({ member: { roles: ["player"] } }) as never),
    ).resolves.toBe(true);
  });
});
