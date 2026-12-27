import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(async () => undefined),
  getActiveGameForChannel: vi.fn(async () => null),
  getGuildSettings: vi.fn(async () => null),
  addRoleToUser: vi.fn(async () => true),
  applyGameChannelPermissions: vi.fn(async () => undefined),
  persistEvents: vi.fn(async () => undefined),
  replyOrEditInteraction: vi.fn(async () => undefined),
}));

vi.mock("@grimkeeper/database", () => ({
  getActiveGameForChannel: mocks.getActiveGameForChannel,
  getGuildSettings: mocks.getGuildSettings,
  prisma: { game: { create: mocks.create } },
}));
vi.mock("./command-context.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("./command-context.js")>(),
  addRoleToUser: mocks.addRoleToUser,
  applyGameChannelPermissions: mocks.applyGameChannelPermissions,
  persistEvents: mocks.persistEvents,
  replyOrEditInteraction: mocks.replyOrEditInteraction,
  deferInteractionReply: vi.fn(async () => undefined),
  setInteractionProgress: vi.fn(async () => undefined),
  createKibThread: vi.fn(async () => ({ threadId: null, mention: null })),
}));
vi.mock("../game-log-thread.js", () => ({
  ensureLogThread: vi.fn(async () => ({ threadId: null, thread: null })),
  postGameLogRoleChange: vi.fn(async () => undefined),
  postGameLog: vi.fn(async () => undefined),
}));

import { GameCommandsMinimal } from "./game-minimal.js";

function role(id: string) { return { id }; }
function interaction(guildId = "second-server", memberRoles: string[] = []) {
  const roles = new Map(["st", "player", "kib"].map((name) => {
    const id = `${guildId}-${name}`;
    return [id, role(id)];
  }));
  return {
    guildId,
    channelId: `${guildId}-town`,
    user: { id: "storyteller" },
    member: { roles: memberRoles, permissions: "8" },
    guild: { id: guildId, roles: { fetch: vi.fn(async () => roles) } },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.addRoleToUser.mockResolvedValue(true);
});

describe("/game setup", () => {
  it("resolves and stores the second server's roles, not the first server's roles", async () => {
    const command = new GameCommandsMinimal();
    const first = interaction("first-server");
    const second = interaction();
    await command.setupIds("first-server-st", "first-server-player", "first-server-kib", undefined, undefined, first as never);
    await command.setup(role("second-server-st") as never, role("second-server-player") as never, role("second-server-kib") as never, undefined, undefined, second as never);
    expect(first.guild.roles.fetch).toHaveBeenCalledOnce();
    expect(second.guild.roles.fetch).toHaveBeenCalledOnce();
    expect(mocks.applyGameChannelPermissions).toHaveBeenLastCalledWith(second.guild, second.channelId, "second-server-st", "second-server-player");
    expect(mocks.create).toHaveBeenLastCalledWith({ data: expect.objectContaining({ guildId: second.guildId, channelId: second.channelId, stRoleId: "second-server-st", playerRoleId: "second-server-player", kibRoleId: "second-server-kib" }) });
  });

  it.each(["picker", "ids"])("rejects a foreign or deleted role before writes (%s)", async (method) => {
    const command = new GameCommandsMinimal();
    const ix = interaction();
    if (method === "picker") {
      await command.setup(role("second-server-st") as never, role("first-server-player") as never, role("second-server-kib") as never, undefined, undefined, ix as never);
    } else {
      await command.setupIds("second-server-st", "first-server-player", "second-server-kib", undefined, undefined, ix as never);
    }
    expect(mocks.replyOrEditInteraction).toHaveBeenCalledWith(ix, expect.objectContaining({ content: expect.stringContaining("`player_role`") }));
    expect(mocks.addRoleToUser).not.toHaveBeenCalled();
    expect(mocks.applyGameChannelPermissions).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects @everyone as a storyteller role", async () => {
    const ix = interaction();
    await new GameCommandsMinimal().setupIds(ix.guildId, "second-server-player", "second-server-kib", undefined, undefined, ix as never);
    expect(ix.guild.roles.fetch).not.toHaveBeenCalled();
    expect(mocks.replyOrEditInteraction).toHaveBeenCalledWith(ix, expect.objectContaining({ content: expect.stringContaining("not @everyone") }));
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("reports role assignment failure without creating a game", async () => {
    const ix = interaction();
    mocks.addRoleToUser.mockResolvedValue(false);
    await new GameCommandsMinimal().setupIds("second-server-st", "second-server-player", "second-server-kib", undefined, undefined, ix as never);
    expect(mocks.replyOrEditInteraction).toHaveBeenCalledWith(ix, expect.objectContaining({ content: expect.stringContaining("Manage Roles") }));
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("does not try to assign a role the storyteller already has", async () => {
    const ix = interaction("second-server", ["second-server-st"]);
    await new GameCommandsMinimal().setupIds("second-server-st", "second-server-player", "second-server-kib", undefined, undefined, ix as never);
    expect(mocks.addRoleToUser).not.toHaveBeenCalled();
    expect(mocks.create).toHaveBeenCalledOnce();
  });
});
