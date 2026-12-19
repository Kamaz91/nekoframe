import { Events } from "discord.js";
import Module from "../../includes/Module.class.js";
import EventsManager from "../../core/EventsManager.js";
import logger from "../../services/logger/index.js";

import LinkChangerSettings from "./Services/settings.js";
import { processMessage } from "./Services/linkChanger.js";

const LinkChangerModule = new Module("LinkChanger")
    .setSettings(LinkChangerSettings)
    .setExecute(() => {
        logger.info("[LinkChanger] module loaded");
        EventsManager.addEventTask(Events.MessageCreate, processMessage);
    });

export default LinkChangerModule;
