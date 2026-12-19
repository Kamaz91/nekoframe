import { ConfigModule } from "../../../types/module.js";

/** Auto purge rule of a single channel. */
export type AutoPurgeChannel = {
    older_than: number;
};

/** Per-guild AutoPurge configuration. */
export interface AutoPurge extends ConfigModule {
    channels: Map<string, AutoPurgeChannel>;
}

/** Row of the `auto_purge_settings` table. */
export interface AutoPurgeSettings {
    id: number;
    guild_id: string;
    channel_id: string;
    older_than: number;
}

/** Row of the `auto_purge_messages` table. */
export interface AutoPurgeMessage {
    guild_id: string;
    channel_id: string;
    message_id: string;
    create_timestamp: number;
}
