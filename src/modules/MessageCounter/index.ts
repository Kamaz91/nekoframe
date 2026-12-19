import { Events } from "discord.js";
import Module from "../../includes/Module.class.js";
import EventsManager from "../../core/EventsManager.js";
import logger from "../../services/logger/index.js";

import commands from "./commands.js";
import MessageCounterSettings from "./Services/settings.js";
import { processMessage } from "./Services/counter.js";

const MessageCounterModule = new Module("MessageCounter")
    .setSettings(MessageCounterSettings)
    .setCommands(commands)
    .setExecute(() => {
        logger.info("[MessageCounter] module loaded");
        EventsManager.addEventTask(Events.MessageCreate, processMessage);
    });

export default MessageCounterModule;
