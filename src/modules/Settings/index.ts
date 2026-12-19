import Module from "../../includes/Module.class.js";
import logger from "../../services/logger/index.js";

import commands from "./commands.js";

// Command only module - it registers its commands and nothing else.
const SettingsModule = new Module("Settings")
    .setCommands(commands)
    .setExecute(() => {
        logger.info("[Settings] module loaded");
    });

export default SettingsModule;
