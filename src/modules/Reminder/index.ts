import Module from "../../includes/Module.class.js";
import logger from "../../services/logger/index.js";

import commands from "./commands.js";
import { StartCron } from "./Services/cronJob.js";

const ReminderModule = new Module("Reminder")
    .setCommands(commands)
    .setExecute(() => {
        logger.info("[Reminder] module loaded");
        StartCron();
    });

export default ReminderModule;
