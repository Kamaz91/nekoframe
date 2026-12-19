/** Kind of event a notification channel / DM subscription is bound to. */
export type LogsType = "message_delete" | "voice_change" | "guild_left";

type NotifierTarget = {
    channelId: string | null;
    usersDM: string[];
};

/** Per-guild Notifier configuration. */
export interface Notifier {
    messageDelete: NotifierTarget;
    voiceChange: NotifierTarget;
    guildLeft: NotifierTarget;
}

/** Row of the `notifier_logs_channels` table. */
export interface NotifierChannels {
    channel_id: string;
    guild_id: string;
    type: LogsType;
    modified_timestamp: number;
    created_timestamp: number;
}

/** Row of the `notifier_users_dm_notifications` table. */
export interface NotifierUsersDM {
    user_id: string;
    guild_id: string;
    type: LogsType;
    enabled: boolean;
    created_timestamp: number;
}
