import Module from "../../includes/Module.class.js";
import logger from "../../services/logger/index.js";

import commands from "./commands.js";

// Command only module - it registers its commands and nothing else.
const ModerationModule = new Module("Moderation")
    .setCommands(commands)
    .setExecute(() => {
        logger.info("[Moderation] module loaded");
    });

export default ModerationModule;
