import { Settings } from "../includes/Settings.class.js";
import client from "./Connection.js";
import { Events } from "discord.js";
import logger from "../services/logger/index.js";

const settingsManager = new Settings.Manager();

client.once(Events.ClientReady, async (readyClient) => {
    logger.info("[Settings] Initializing guild modules...");
    try {
        const guildsCollection = await readyClient.guilds.fetch();
        for (const [guildId] of guildsCollection) {
            settingsManager.ensureGuildModules(guildId);
            settingsManager.loadGuildData(guildId);
        }
        logger.info(`[Settings] Initialized ${guildsCollection.size} guilds.`);
    } catch (error) {
        logger.error("[Settings] Error during guild initialization");
        logger.error(error);
    }
});

client.on(Events.GuildCreate, (guild) => {
    logger.info(`[Settings] New guild joined: ${guild.id}`);
    settingsManager.ensureGuildModules(guild.id);
    settingsManager.loadGuildData(guild.id);
});

export { settingsManager };