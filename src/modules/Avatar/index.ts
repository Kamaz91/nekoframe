import Module from "../../includes/Module.class.js";
import logger from "../../services/logger/index.js";

import commands from "./commands.js";

// Command only module - it registers its commands and nothing else.
const AvatarModule = new Module("Avatar")
    .setCommands(commands)
    .setExecute(() => {
        logger.info("[Avatar] module loaded");
    });

export default AvatarModule;
