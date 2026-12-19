import type { MessageCounter, MessageCounterChannelList, MessageCounterSettings } from "../Types/messageCounter.js";
import { Settings } from "../../../includes/Settings.class.js";

declare module "../../../types/config.js" {
    interface ConfigModules {
        MessageCounter: MessageCounter;
    }
}

type DB = {
    guildSettings: MessageCounterSettings[];
    channelList: MessageCounterChannelList[];
};

/**
 * ModuleConfig for MessageCounter.
 * processData(guildId) returns MessageCounter config for ONE guild.
 * The `enabled` state is managed separately via loadGuildData / isEnabled().
 */
const MessageCounterModule = new Settings.ModuleConfig<DB, MessageCounter>("MessageCounter");

MessageCounterModule.addTables([
    { tableName: "message_counter_guild_settings", alias: "guildSettings" },
    { tableName: "message_counter_channel_list", alias: "channelList" },
]);

MessageCounterModule.addProcessingFunction((data) => {
    const db = data.guildSettings?.[0];
    const channels = new Map<string, { id: string }>();
    for (const ch of data.channelList ?? []) {
        channels.set(ch.channel_id, { id: ch.channel_id });
    }
    return {
        enabled: false,
        bots: db?.bots ?? false,
        hidden: db?.is_hidden ?? false,
        listing: {
            type: (db?.listing ?? "all") as "all" | "whitelist" | "blacklist",
            channels,
        },
    };
});

MessageCounterModule.addDefaults(() => ({
    enabled: false,
    bots: false,
    hidden: false,
    listing: {
        type: "all",
        channels: new Map(),
    },
}));

export default MessageCounterModule;
