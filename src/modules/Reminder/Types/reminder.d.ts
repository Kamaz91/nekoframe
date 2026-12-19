/** Row of the `memento_data` table. */
export interface Reminder {
    id: number;
    user_id: string;
    guild_id: string | null;
    channel_id: string;
    message_id: string;
    message_link: string;
    type: "guild" | "dm";
    additional_text: string;
    is_active: boolean;
    created_timestamp: number;
    fulfillment_timestamp: number;
}

/** Data needed to create a new reminder. */
export type NewReminder = Pick<Reminder,
    "user_id" |
    "guild_id" |
    "channel_id" |
    "message_id" |
    "message_link" |
    "type" |
    "additional_text" |
    "fulfillment_timestamp">;
