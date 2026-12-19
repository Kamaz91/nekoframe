import { settingsManager } from "../../../core/Settings.js";
import { Message } from "discord.js";
import { Database } from "../../../services/database/index.js";
import moment from "moment";
import logger from "../../../services/logger/index.js";

export async function processMessage(message: Message) {
    if (!message.inGuild()) return;

    const guildId = message.guildId;
    const channelId = message.channelId;

    try {
        if (!settingsManager.hasGuild(guildId)) return;
        if (!settingsManager.isModuleEnabled(guildId, "AutoPurge")) return;

        const data = await settingsManager.getModule(guildId, "AutoPurge").getData();
        if (data.channels.has(channelId)) {
            insertMessage(guildId, channelId, message.id);
        }
    } catch (error) {
        logger.error("[AutoPurge] processMessage error");
        logger.error(error);
    }
}

function insertMessage(guild_id: string, channel_id: string, message_id: string) {
    Database()("auto_purge_messages")
        .insert({
            message_id,
            channel_id,
            guild_id,
            create_timestamp: moment().valueOf(),
        })
        .catch((err) => {
            logger.error("[AutoPurge] insertMessage error");
            logger.error(JSON.stringify(err));
        });
}
