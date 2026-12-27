import { OverwriteType } from "discord.js";
import { describe, expect, it, vi } from "vitest";

const { getGuildSettings } = vi.hoisted(() => ({
  getGuildSettings: vi.fn(async (guildId: string) => ({ adminRoleIds: `${guildId}-helper,first-server-stale` })),
}));
vi.mock("@grimkeeper/database", () => ({ getGuildSettings }));

import { applyChannelPinPermissions, applyGameChannelPermissions, PLAYER_THREAD_PERMISSIONS, ST_PIN_PERMISSION, ST_THREAD_PERMISSIONS } from "./command-context.js";

function secondServer() {
  const edit = vi.fn(async (_id: string, _permissions: object, _options: object) => undefined);
  const channel = {
    id: "second-town",
    isThread: () => false,
    permissionsFor: () => ({ has: () => true }),
    permissionOverwrites: { edit },
  };
  const roleIds = ["second-server-st", "second-server-player", "second-server-helper"];
  const guild = {
    id: "second-server",
    client: { user: { id: "bot-user" } },
    members: { me: {} },
    channels: { fetch: vi.fn(async () => channel) },
    roles: { fetch: vi.fn(async () => new Map(roleIds.map((id) => [id, { id }]))), cache: new Map([["first-server-stale", { id: "first-server-stale" }]]) },
  };
  return { guild, edit };
}

describe("guild-scoped channel permissions", () => {
  it("uses only current-server roles for thread and pin overwrites", async () => {
    const { guild, edit } = secondServer();
    const result = await applyGameChannelPermissions(guild as never, "second-town", "second-server-st", "second-server-player");
    expect(getGuildSettings).toHaveBeenCalledWith("second-server");
    expect(guild.roles.fetch).toHaveBeenCalledOnce();
    expect(edit).toHaveBeenCalledWith("second-server-st", ST_THREAD_PERMISSIONS, { type: OverwriteType.Role });
    expect(edit).toHaveBeenCalledWith("second-server-player", PLAYER_THREAD_PERMISSIONS, { type: OverwriteType.Role });
    expect(edit).toHaveBeenCalledWith("second-server-helper", ST_THREAD_PERMISSIONS, { type: OverwriteType.Role });
    expect(edit).toHaveBeenCalledWith("second-server-helper", ST_PIN_PERMISSION, { type: OverwriteType.Role });
    expect(edit).toHaveBeenCalledWith("bot-user", ST_PIN_PERMISSION, { type: OverwriteType.Member });
    expect(edit.mock.calls.map((call) => call[0])).not.toContain("first-server-stale");
    expect(result).toMatchObject({ pinOk: 4, pinFailed: 1 });
  });

  it("skips foreign role IDs on a kib channel too", async () => {
    const { guild, edit } = secondServer();
    const result = await applyChannelPinPermissions(guild as never, "second-town", ["first-server-st", "second-server-st"]);
    expect(edit.mock.calls.map((call) => call[0])).toEqual(["second-server-st", "second-server-helper", "bot-user"]);
    expect(result).toMatchObject({ pinOk: 3, pinFailed: 2 });
  });
});
