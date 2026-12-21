# neko-framework

Module based Discord bot framework on top of discord.js 14 and Knex (PostgreSQL).
The framework owns the client, interaction routing, event fan-out, per-guild
module settings, command registration and migrations; a bot project only
writes modules.

## Install

```jsonc
// package.json of the bot
"dependencies": {
    "neko-framework": "github:Kamaz91/nekoframe#v0.1.0",   // from GitHub (tag)
    // "neko-framework": "file:../neko-framework",               // local development
    "discord.js": "^14.27.0",
    "knex": "^3.1.0",
    "pg": "^8.23.1"
}
```

`discord.js`, `knex` and `pg` are peer dependencies: the bot installs them, so
there is exactly one copy of each. Installing from git runs `prepare`, which
builds the package.

For a local `file:` dependency add `install-links=true` to the bot's `.npmrc`,
so npm copies the package instead of symlinking it (a symlink would resolve the
framework's own dev copies of discord.js/knex). After changing the framework:
`npm run build` here, then `npm install ../neko-framework` in the bot.

## Usage

```ts
import { createBot } from "neko-framework";
import modules from "./EnabledModules.js";

const bot = createBot({
    token: async (db) => (await db("api_tokens").where({ token_type: "discord" }).first()).token,
    intents: ["Guilds", "GuildMessages", "MessageContent"],
    database: { client: "pg", connection: { /* ... */ } },
    logger: { level: 2, dir: "./Logs" },      // or a ready winston logger
    modules,
});

await bot.start();
```

### Module

```ts
import { Module, InteractionObject, type CommandDefinition } from "neko-framework";
import { SlashCommandBuilder, ChatInputCommandInteraction, Events } from "discord.js";

const ping: CommandDefinition = {
    registration: new SlashCommandBuilder().setName("ping").setDescription("Ping Pong!").toJSON(),
    interactions: [
        new InteractionObject<ChatInputCommandInteraction>("ping")
            .setExecutable(async (interaction, id, ctx) => {
                await interaction.reply("Pong!");
            })
    ]
};

export default new Module("Ping")
    .setCommands([ping])
    .setExecute((ctx) => {
        // ctx: bot, client, db, logger, settings, events, interactions, reactions, moduleName
        ctx.events.addEventTask(Events.MessageCreate, (message) => { /* ... */ });
    });
```

Buttons, modals and select menus use a `customId` of `name` or `name:<id>`;
the handler registered as `name` receives the id as its second argument.

### Reactions

`ctx.reactions` registers reaction listeners owned by the module. The manager
reads raw gateway packets, so it also works for messages that are not cached
(e.g. a reaction-role message after a restart) without enabling partials.
Needs the `GuildMessageReactions` intent (`DirectMessageReactions` for DMs).

```ts
.setExecute((ctx) => {
    // one message
    ctx.reactions.onMessage(messageId, async (event) => {
        const member = await event.fetchMember();
        await member?.roles.add(roleId);
    }, { emojis: ["✅", "<:neko:123456789012345678>"] });

    // a channel together with its threads, add + remove
    ctx.reactions.onChannel(channelId, async (event) => { /* ... */ },
        { includeThreads: true, events: ["add", "remove"] });

    // a single thread
    ctx.reactions.onThread(threadId, (event) => { /* ... */ });

    // one user, or members with a role (anywhere, or narrowed by the options)
    ctx.reactions.onUser(userId, (event) => { /* ... */ }, { guildId });
    ctx.reactions.onRole([modRoleId, adminRoleId], (event) => { /* ... */ }, { channelId });

    // everything at once
    const listener = ctx.reactions.listen({
        guildId,                       // or messageId / channelId; none = everywhere
        events: ["add"],               // add | remove | removeAll | removeEmoji
        emojis: ["👍"],                // unicode, id, "name:id" or "<:name:id>"
        userIds: [userId],
        roleIds: [roleId],             // members with these roles (AND with userIds)
        roleMatch: "any",              // any (default) | all
        ignoreBots: true,              // default true
        ignoreSelf: true,              // default true
        requireModuleEnabled: true,    // only where the module is enabled in the guild
        filter: async (event) => event.messageAuthorId === userId,
        once: false,
        maxCalls: 10,
        expiresIn: 60_000,             // ms
        removeOnDelete: true,          // drop it with its message/channel (default true)
        onEnd: (reason) => { /* removed | expired | limit | messageDeleted | channelDeleted */ },
        handler: async (event, listener) => {
            await event.removeUserReaction();
        },
    });
    listener.remove();
});
```

The event carries ids only (`guildId`, `channelId`, `messageId`, `userId`,
`emoji`, `emojiKey`, `messageAuthorId`, `burst`, `member`); everything else is
fetched on demand: `fetchMessage()`, `fetchChannel()`, `fetchUser()`,
`fetchMember()`, `fetchReaction()`. `ctx.reactions.removeAll()` drops every
listener of the module; `bot.reactions` is the global manager. A handler that
throws is logged and does not affect other listeners.

### Per-guild settings

```ts
import { Settings, type ConfigModule } from "neko-framework";

interface Quotes extends ConfigModule { channelId?: string }

declare module "neko-framework" {
    interface ConfigModules { Quotes: Quotes }
}

const settings = new Settings.ModuleConfig<{ guildSettings: any[] }, Quotes>("Quotes");
settings.addTables({ tableName: "quotes_guild_settings", alias: "guildSettings" });
settings.addDefaults(() => ({ enabled: false }));
settings.addProcessingFunction((data) => ({ enabled: true, channelId: data.guildSettings[0]?.channel_id }));
```

`bot.settings.isModuleEnabled(guildId, "Quotes")` and
`bot.settings.getModule(guildId, "Quotes").getData()` are typed from the registry.
The enabled state lives in the `modules_settings` table.

### Commands

```ts
import { registerCommands } from "neko-framework";
await registerCommands(modules, { token, clientId, guildId /* optional */ });
```

### Migrations

The framework ships the `modules_settings` table (`neko_*` files). Run them
together with the bot's own:

```ts
import { runMigrations, migrationsConfig } from "neko-framework";
await runMigrations(db, [botMigrationsDir]);
// knexfile: migrations: migrationsConfig([botMigrationsDir])
```

Knex sorts files of all directories together by name, so migration names have
to be unique across directories.

## Versioning

`0.x` - minor versions may break the API. Release by tagging: `git tag v0.1.1 && git push --tags`.
