import Module from "../../includes/Module.class.js";
import logger from "../../services/logger/index.js";

import commands from "./commands.js";

// Command only module - it registers its commands and nothing else.
const LastFMModule = new Module("LastFM")
    .setCommands(commands)
    .setExecute(() => {
        logger.info("[LastFM] module loaded");
    });

export default LastFMModule;
