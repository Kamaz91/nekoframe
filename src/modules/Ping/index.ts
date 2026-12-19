import Module from "../../includes/Module.class.js";
import logger from "../../services/logger/index.js";

import commands from "./commands.js";

// Command only module - it registers its commands and nothing else.
const PingModule = new Module("Ping")
    .setCommands(commands)
    .setExecute(() => {
        logger.info("[Ping] module loaded");
    });

export default PingModule;
