import { Events } from "discord.js";
import Module from "../../includes/Module.class.js";
import EventsManager from "../../core/EventsManager.js";
import logger from "../../services/logger/index.js";

import commands from "./commands.js";
import { processMessage } from "./Services/embedFixer.js";

const EmbedFixerModule = new Module("EmbedFixer")
    .setCommands(commands)
    .setExecute(() => {
        logger.info("[EmbedFixer] module loaded");
        EventsManager.addEventTask(Events.MessageCreate, processMessage);
    });

export default EmbedFixerModule;
