import logger from "../services/logger/index.js";
import type Config from "./config.class.js";
import Module from "./Module.class.js";
import InteractionManager from "../core/InteractionManager.js";
import { settingsManager } from "../core/Settings.js";

export default class ModuleManager {
    public RegisteredModules: Map<string, Module>;

    constructor() {
        this.RegisteredModules = new Map();
    }

    /**
     * Registers a module in the core.
     * Only the settings template is applied right away — it has to be known
     * before the client is ready. Commands and the module code are started later
     * by {@link ExecuteModules}.
     * @param module - module built with the Module class.
     */
    addModule(module: Module) {
        if (this.RegisteredModules.has(module.name)) {
            logger.error("ModuleManager: Can't register Module:" + module.name + " already exists");
            return;
        }

        this.RegisteredModules.set(module.name, module);

        if (module.settings) {
            settingsManager.addModuleTemplate(module.settings);
            logger.info("ModuleManager: Registered settings template for " + module.name);
        }

        logger.info("ModuleManager: Registered Module " + module.name);
    }

    /**
     * Registers every module from the given list.
     * @param modules - list imported from EnabledModules.
     */
    addModules(modules: Module[]) {
        for (const module of modules) {
            this.addModule(module);
        }
    }

    setConfigReadyListener(config: Config) {
        logger.info("ModuleManager: Config state " + config.state.state);
        config.whenReady(() => { this.ExecuteModules() });
    }

    /**
     * Starts every registered module: its commands are registered in the
     * InteractionManager and its `execute` function is called.
     */
    ExecuteModules() {
        if (this.RegisteredModules.size <= 0) {
            logger.info("ModuleManager: No Registered Modules to start");
            return;
        }

        logger.info("ModuleManager: Starting Modules");
        for (const [Name, Module] of this.RegisteredModules) {
            logger.info("ModuleManager: Starting Module " + Name);
            try {
                this.registerModuleCommands(Module);
                Module.execute();
            } catch (error) {
                logger.error("[ModuleManager] Module Error: " + Name);
                logger.error(error);
            }
        }

        logger.info("************************************");
        logger.info("*   Bot is ready and operational   *");
        logger.info("************************************");
    }

    /**
     * Registers every interaction handler provided by the module's commands.
     * @param module - module being started.
     */
    private registerModuleCommands(module: Module) {
        if (module.commands.length <= 0) {
            return;
        }

        for (const command of module.commands) {
            for (const interaction of command.interactions) {
                InteractionManager.addInteraction(interaction);
            }
        }

        logger.info(`ModuleManager: Registered ${module.commands.length} command(s) of Module ${module.name}`);
    }
}
