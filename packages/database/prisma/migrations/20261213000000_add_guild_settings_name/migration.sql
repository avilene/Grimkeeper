-- Cached from Discord only when an admin explicitly refreshes the guild.
ALTER TABLE "GuildSettings" ADD COLUMN "guildName" TEXT;
