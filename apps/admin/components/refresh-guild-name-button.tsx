"use client";

import { useActionState } from "react";

import { refreshGuildName, type SaveResult } from "@/actions/guild-settings";
import { SaveStatus, SubmitButton } from "@/components/save-form";

export function RefreshGuildNameButton({ guildId }: { guildId: string }) {
  const [result, action] = useActionState<SaveResult | null, FormData>(
    refreshGuildName.bind(null, guildId),
    null,
  );

  return (
    <form action={action} className="flex items-center gap-2">
      <SubmitButton variant="outline" pendingLabel="Refreshing…">
        Refresh guild
      </SubmitButton>
      <SaveStatus result={result} />
    </form>
  );
}
