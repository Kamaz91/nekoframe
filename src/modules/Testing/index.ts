import Module from "../../includes/Module.class.js";
import logger from "../../services/logger/index.js";

import commands from "./commands.js";

// Command only module - it registers its commands and nothing else.
const TestingModule = new Module("Testing")
    .setCommands(commands)
    .setExecute(() => {
        logger.info("[Testing] module loaded");
    });

export default TestingModule;
