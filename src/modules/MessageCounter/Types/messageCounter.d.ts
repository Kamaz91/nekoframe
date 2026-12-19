import { ConfigModule } from "../../../types/module.js";

/** Per-guild MessageCounter configuration. */
export interface MessageCounter extends ConfigModule {
    bots: boolean;
    hidden: boolean;
    listing: {
        type: "all" | "whitelist" | "blacklist";
        channels: Map<string, { id: string }>;
    };
}

/** Row of the `message_counter_guild_settings` table. */
export interface MessageCounterSettings {
    enabled: boolean;
    guild_id: string;
    is_hidden: boolean;
    bots: boolean;
    listing: "all" | "whitelist" | "blacklist";
}

/** Row of the `message_counter_channel_list` table. */
export interface MessageCounterChannelList {
    guild_id: string;
    channel_id: string;
}

/** Row of the `message_counter_user_stats` table. */
export interface MessageCounterUserStats {
    user_id: string;
    guild_id: string;
    total_messages: number;
    total_words: number;
    total_chars: number;
    total_attachments: number;
    last_message_timestamp: number;
    created_timestamp: number;
}
