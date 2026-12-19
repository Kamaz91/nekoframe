import { ButtonStyle, ChatInputCommandInteraction, MessageContextMenuCommandInteraction, Snowflake } from "discord.js";

type guildId = Snowflake;

interface QuoteData {
    Id: Snowflake;
    Interaction: MessageContextMenuCommandInteraction | ChatInputCommandInteraction;
    userId: Snowflake;
    guildId: guildId;
    Quote: QuoteContent;
}

interface DataStore {
    Quotes: Map<guildId, Map<string, QuoteData>>;
}

interface ButtonTemplate {
    id: Snowflake;
    name: string;
    style: ButtonStyle;
}

interface QuoteContent {
    fields: Array<{
        name: string,
        content: string
    }>;
    messageLink: string;
    title: string;
}
/** Row of the `quotes` table. */
export interface Quote {
    id: number;
    quote_guild_position: number;
    user_id: string;
    guild_id: string;
    text: string;
    created_timestamp: number;
    data: QuoteContent;
    hidden: boolean;
}
