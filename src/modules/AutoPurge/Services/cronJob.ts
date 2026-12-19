import { CronJob } from "cron";
import { settingsManager } from "../../../core/Settings.js";
import Client from "../../../core/Connection.js";
import { Database } from "../../../services/database/index.js";
import moment from "moment";
import { AutoPurgeMessage } from "../Types/autoPurge.js";
import logger from "../../../services/logger/index.js";

export function StartCron() {
    const autoPurge = new CronJob("0 0 */1 * * *", CronTask);
    logger.info("AutoPurge: channels job started");
    autoPurge.start();
    process.on("SIGINT", () => { autoPurge.stop(); });
}

async function CronTask() {
    try {
        const data = await prepareData();
        const messages = PrepareMessages(data);
        deleteMessages(messages);
    } catch (error) {
        logger.error("[AutoPurge] Error while executing cron task");
        logger.error(error);
    }
}

async function prepareData(): Promise<AutoPurgeMessage[]> {
    const guildsCollection = await Client.guilds.fetch();
    let query = Database()("auto_purge_messages");
    let hasCondition = false;

    for (const [guildId] of guildsCollection) {
        try {
            if (!settingsManager.hasGuild(guildId)) continue;
            if (!settingsManager.isModuleEnabled(guildId, "AutoPurge")) continue;

            const guildData = await settingsManager.getModule(guildId, "AutoPurge").getData();

            for (const [channelId, channel] of guildData.channels) {
                const timeDiff = moment().subtract(channel.older_than, "h").valueOf();
                query = query.orWhere(function () {
                    this.andWhere({ guild_id: guildId, channel_id: channelId });
                    this.andWhere("create_timestamp", "<", timeDiff);
                });
                hasCondition = true;
            }
        } catch (error) {
            logger.error(`[AutoPurge] Error processing guild ${guildId}`);
            logger.error(error);
        }
    }

    if (!hasCondition) return [];

    return query
        .then((rows: AutoPurgeMessage[]) => rows)
        .catch((err) => {
            logger.error(err);
            return [];
        });
}

function PrepareMessages(messages: AutoPurgeMessage[]): Map<string, string[]> {
    const byChannel = new Map<string, string[]>();
    for (const msg of messages) {
        if (!byChannel.has(msg.channel_id)) byChannel.set(msg.channel_id, []);
        byChannel.get(msg.channel_id)!.push(msg.message_id);
    }
    return byChannel;
}

function deleteMessages(byChannel: Map<string, string[]>) {
    for (const [channelId, ids] of byChannel) {
        const channel = Client.channels.resolve(channelId);
        if (channel?.isTextBased() && !channel.isDMBased()) {
            (channel as any).bulkDelete(ids).then(() => releaseDatabaseMessages(ids));
        }
    }
}

function releaseDatabaseMessages(messages: string[]) {
    Database()("auto_purge_messages")
        .whereIn("message_id", messages)
        .del()
        .catch(logger.error);
}
