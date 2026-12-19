import type { Notifier, NotifierChannels, NotifierUsersDM } from "../Types/notifier.js";
import { Settings } from "../../../includes/Settings.class.js";

declare module "../../../types/config.js" {
    interface ConfigModules {
        Notifier: Notifier;
    }
}

type LogsType = "message_delete" | "voice_change" | "guild_left";

type DB = {
    logChannels: NotifierChannels[];
    dmUsers: NotifierUsersDM[];
};

/**
 * ModuleConfig for Notifier.
 * processData(guildId) returns Notifier config for ONE guild.
 */
const NotifierModule = new Settings.ModuleConfig<DB, Notifier>("Notifier");

NotifierModule.addTables([
    { tableName: "notifier_logs_channels", alias: "logChannels" },
    { tableName: "notifier_users_dm_notifications", alias: "dmUsers" },
]);

NotifierModule.addProcessingFunction((data) => {
    const findChannel = (type: LogsType): string | null =>
        (data.logChannels ?? []).find((c) => c.type === type)?.channel_id ?? null;

    const findDMs = (type: LogsType): string[] =>
        (data.dmUsers ?? []).filter((d) => d.type === type).map((d) => d.user_id);

    return {
        messageDelete: {
            channelId: findChannel("message_delete"),
            usersDM: findDMs("message_delete"),
        },
        voiceChange: {
            channelId: findChannel("voice_change"),
            usersDM: findDMs("voice_change"),
        },
        guildLeft: {
            channelId: findChannel("guild_left"),
            usersDM: findDMs("guild_left"),
        },
    };
});

NotifierModule.addDefaults(() => ({
    messageDelete: { channelId: null, usersDM: [] },
    voiceChange: { channelId: null, usersDM: [] },
    guildLeft: { channelId: null, usersDM: [] },
}));

export default NotifierModule;
