import type { Bot } from "./Bot.js";
import type { Module } from "./Module.js";
import type { ModuleContext } from "./types.js";

export class ModuleManager {
    public readonly RegisteredModules: Map<string, Module> = new Map();

    private started = false;

    constructor(private readonly bot: Bot) { }

    /**
     * Registers a module.
     * Only the settings template is applied right away - it has to be known
     * before the client is ready. Commands and the module code are started
     * later by {@link startModules}.
     */
    addModule(module: Module) {
        const logger = this.bot.logger;

        if (this.RegisteredModules.has(module.name)) {
            logger.error("[ModuleManager] Can't register Module: " + module.name + " already exists");
            return;
        }
        if (this.started) {
            logger.error("[ModuleManager] Can't register Module: " + module.name + " - modules were already started");
            return;
        }

        this.RegisteredModules.set(module.name, module);

        if (module.settings) {
            this.bot.settings.addModuleTemplate(module.settings);
            logger.info("[ModuleManager] Registered settings template for " + module.name);
        }

        logger.info("[ModuleManager] Registered Module " + module.name);
    }

    addModules(modules: Module[]) {
        for (const module of modules) {
            this.addModule(module);
        }
    }

    /** Builds the context handed to a module and to its interaction handlers. */
    createContext(moduleName: string): ModuleContext {
        const bot = this.bot;
        const ctx = {
            bot,
            client: bot.client,
            db: bot.db,
            logger: bot.logger,
            settings: bot.settings,
            events: bot.events,
            interactions: bot.interactions,
            moduleName,
        } as ModuleContext;
        ctx.reactions = bot.reactions.forModule(moduleName, ctx);
        return ctx;
    }

    /**
     * Starts every registered module once: its commands are registered in the
     * InteractionManager and its `execute` function is called.
     */
    async startModules() {
        const logger = this.bot.logger;

        if (this.started) return;
        this.started = true;

        if (this.RegisteredModules.size <= 0) {
            logger.info("[ModuleManager] No Registered Modules to start");
            return;
        }

        logger.info("[ModuleManager] Starting Modules");
        for (const [name, module] of this.RegisteredModules) {
            logger.info("[ModuleManager] Starting Module " + name);
            try {
                const ctx = this.createContext(name);
                this.registerModuleCommands(module, ctx);
                await module.execute(ctx);
            } catch (error) {
                logger.error("[ModuleManager] Module Error: " + name);
                logger.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
            }
        }
    }

    private registerModuleCommands(module: Module, ctx: ModuleContext) {
        if (module.commands.length <= 0) return;

        for (const command of module.commands) {
            for (const interaction of command.interactions) {
                this.bot.interactions.addInteraction(interaction, ctx);
            }
        }

        this.bot.logger.info(`[ModuleManager] Registered ${module.commands.length} command(s) of Module ${module.name}`);
    }
}
