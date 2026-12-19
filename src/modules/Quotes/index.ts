import Module from "../../includes/Module.class.js";
import logger from "../../services/logger/index.js";

import commands from "./commands.js";
import QuotesSettings from "./Services/settings.js";

// Quotes has no event handlers - the whole logic lives in the /quote command.
const QuotesModule = new Module("Quotes")
    .setSettings(QuotesSettings)
    .setCommands(commands)
    .setExecute(() => {
        logger.info("[Quotes] module loaded");
    });

export default QuotesModule;
