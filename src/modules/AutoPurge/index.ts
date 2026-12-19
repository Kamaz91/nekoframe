import { Events } from "discord.js";
import Module from "../../includes/Module.class.js";
import EventsManager from "../../core/EventsManager.js";
import logger from "../../services/logger/index.js";

import AutoPurgeSettings from "./Services/settings.js";
import { processMessage } from "./Services/collector.js";
import { StartCron } from "./Services/cronJob.js";

const AutoPurgeModule = new Module("AutoPurge")
    .setSettings(AutoPurgeSettings)
    .setExecute(() => {
        logger.info("[AutoPurge] module loaded");
        EventsManager.addEventTask(Events.MessageCreate, processMessage);
        StartCron();
    });

export default AutoPurgeModule;
