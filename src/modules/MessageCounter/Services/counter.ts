import { Message } from "discord.js";
import { settingsManager } from "../../../core/Settings.js";
import moment from "moment";
import { Database } from "../../../services/database/index.js";
import logger from "../../../services/logger/index.js";

export async function processMessage(message: Message) {
    const user = message.author;
    const channelId = message.channelId;
    const guildId = message.guildId;

    if (!guildId) return;

    logger.debug("[MessageCounter] Processing message guild: " + guildId + " channel: " + channelId + " user: " + user.id);

    try {
        if (!settingsManager.hasGuild(guildId)) {
            logger.debug("[MessageCounter] Guild not registered in settingsManager");
            return;
        }
        if (!settingsManager.isModuleEnabled(guildId, "MessageCounter")) {
            logger.debug("[MessageCounter] MessageCounter is disabled in guild: " + guildId);
            return;
        }

        const guildData = await settingsManager.getModule(guildId, "MessageCounter").getData();

        if (!guildData.bots && user.bot) {
            logger.debug("[MessageCounter] Bot message, not counting");
            return;
        }

        if (guildData.listing.type === "whitelist" && !guildData.listing.channels.has(channelId)) {
            logger.debug("[MessageCounter] Channel not in whitelist");
            return;
        }
        if (guildData.listing.type === "blacklist" && guildData.listing.channels.has(channelId)) {
            logger.debug("[MessageCounter] Channel in blacklist");
            return;
        }

        const emojis = message.content.match(/<a?:.+?:\d{18}>|\p{Extended_Pictographic}/gu);
        if (emojis) console.log(emojis);

        const words = message.content.split(" ").length;
        const chars = message.content.replaceAll(" ", "").length;
        const attachments = message.attachments.size;

        logger.debug("[MessageCounter] Words: " + words + " Chars: " + chars + " Attachments: " + attachments);
        incrementGuildCurrentHour(guildId);
        incrementUserHour(user.id, guildId);
        incrementUserStats(user.id, guildId, words, chars, attachments);
    } catch (error) {
        logger.error("[MessageCounter] processMessage error");
        logger.error(error);
    }
}

function incrementUserHour(user_id: string, guild_id: string) {
    const ymd = moment().format("YYYYMMDD");
    const hour = moment().format("H");

    Database()("message_counter")
        .increment(hour, 1)
        .where({ user_id, guild_id, ymd })
        .then((rows) => { if (rows <= 0) InsertUserDay(user_id, guild_id); })
        .catch((err) => {
            logger.error("[MessageCounter] incrementUserHour error");
            logger.error(JSON.stringify(err));
        });
}

function incrementUserStats(user_id: string, guild_id: string, words: number, chars: number, attachments: number) {
    Database()("message_counter_user_stats")
        .where({ user_id, guild_id })
        .increment("total_messages", 1)
        .increment("total_words", words)
        .increment("total_chars", chars)
        .increment("total_attachments", attachments)
        .update({ last_message_timestamp: moment().valueOf() })
        .then((rows) => { if (rows <= 0) InsertUserStats(user_id, guild_id, words, chars, attachments); })
        .catch((err) => {
            logger.error("[MessageCounter] incrementUserStats error");
            logger.error(JSON.stringify(err));
        });
}

function incrementGuildCurrentHour(guild_id: string) {
    const hour = moment().format("H");

    Database()("message_counter_guilds")
        .where({ guild_id, ymd: moment().format("YYYYMMDD") })
        .increment(hour, 1)
        .then((rows) => { if (rows <= 0) InsertGuildDay(guild_id); })
        .catch((err) => {
            logger.error("[MessageCounter] incrementGuildCurrentHour error");
            logger.error(JSON.stringify(err));
        });
}

function InsertUserDay(user_id: string, guild_id: string) {
    const ymd = moment().format("YYYYMMDD");
    const hour = moment().format("H");

    Database()("message_counter")
        .insert({ user_id, guild_id, ymd, [hour]: 1 })
        .catch((err) => {
            logger.error("[MessageCounter] InsertUserDay error");
            logger.error(JSON.stringify(err));
        });
}

function InsertUserStats(user_id: string, guild_id: string, words: number, chars: number, attachments: number) {
    const timestamp = moment().valueOf();
    Database()("message_counter_user_stats")
        .insert({
            user_id, guild_id,
            created_timestamp: timestamp,
            last_message_timestamp: timestamp,
            total_messages: 1,
            total_words: words,
            total_chars: chars,
            total_attachments: attachments,
        })
        .catch((err) => {
            logger.error("[MessageCounter] InsertUserStats error");
            logger.error(JSON.stringify(err));
        });
}

function InsertGuildDay(guild_id: string) {
    const hour = moment().format("H");
    Database()("message_counter_guilds")
        .insert({ guild_id, ymd: moment().format("YYYYMMDD"), [hour]: 1 })
        .catch((err) => {
            logger.error("[MessageCounter] InsertGuildDay error");
            logger.error(JSON.stringify(err));
        });
}
