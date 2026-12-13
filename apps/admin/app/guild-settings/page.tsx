import Link from "next/link";

import { GuildSettingsForm } from "@/components/guild-settings-form";
import { RefreshGuildNameButton } from "@/components/refresh-guild-name-button";
import { WarnBanner } from "@/components/banners";
import { LocalTime } from "@/components/local-time";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Guild settings" };

export default async function GuildSettingsPage() {
  await requireAdmin();
  const rows = await prisma.guildSettings.findMany({
    orderBy: { guildId: "asc" },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Guild settings</h1>
      <WarnBanner>
        Settings for each Discord server: who can use commands, helper roles, reminder roles, and the
        archive category. Prefer <code>/setup</code> in Discord after inviting the bot. Servers
        without a row here use the shared bot defaults.
      </WarnBanner>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Create</h2>
        <GuildSettingsForm />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">All guilds ({rows.length})</h2>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No guild settings yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Guild</TableHead>
                <TableHead>Allowed roles</TableHead>
                <TableHead>Archives category</TableHead>
                <TableHead>Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.guildId}>
                  <TableCell>
                    <div className="space-y-1.5">
                      <Link
                        href={`/guild-settings/${row.guildId}`}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        {row.guildName ?? "Unnamed guild"}
                      </Link>
                      <p className="font-mono text-xs text-muted-foreground">{row.guildId}</p>
                      <RefreshGuildNameButton guildId={row.guildId} />
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {row.allowedRoleIds != null && row.allowedRoleIds !== "" ? (
                      row.allowedRoleIds
                    ) : row.allowedRoleIds === "" ? (
                      <span className="text-muted-foreground">open</span>
                    ) : (
                      <span className="text-muted-foreground">env</span>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {row.archiveCategoryId ? (
                      row.archiveCategoryId
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    <LocalTime value={row.updatedAt} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
