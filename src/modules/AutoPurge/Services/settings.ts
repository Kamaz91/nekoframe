import type { AutoPurge, AutoPurgeSettings } from "../Types/autoPurge.js";
import { Settings } from "../../../includes/Settings.class.js";

declare module "../../../types/config.js" {
    interface ConfigModules {
        AutoPurge: AutoPurge;
    }
}

type DB = {
    channels: AutoPurgeSettings[];
};

/**
 * ModuleConfig for AutoPurge.
 * processData(guildId) returns AutoPurge config for ONE guild.
 * The `enabled` state is managed separately via loadGuildData / isEnabled().
 */
const AutoPurgeModule = new Settings.ModuleConfig<DB, AutoPurge>("AutoPurge");

AutoPurgeModule.addTables([
    { tableName: "auto_purge_settings", alias: "channels" },
]);

AutoPurgeModule.addProcessingFunction((data) => {
    const channels = new Map<string, { older_than: number }>();
    for (const ch of data.channels ?? []) {
        channels.set(ch.channel_id, { older_than: ch.older_than });
    }
    return { enabled: false, channels };
});

AutoPurgeModule.addDefaults(() => ({
    enabled: false,
    channels: new Map(),
}));

export default AutoPurgeModule;
