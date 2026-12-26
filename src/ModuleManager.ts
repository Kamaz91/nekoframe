import type { Bot } from "./Bot.js";
import type { ConnectionName } from "./ConnectionManager.js";
import { ModuleEvents } from "./EventsManager.js";
import type { Module } from "./Module.js";
import type { ModuleContext } from "./types.js";

export class ModuleManager {
    public readonly RegisteredModules: Map<string, Module> = new Map();

    private started = false;
    private readonly contexts: Map<string, ModuleContext> = new Map();
    /** Modules whose code has not run yet, because a connection they need was down. */
    private readonly waiting: Set<string> = new Set();
    private readonly executed: Set<string> = new Set();
    private starting: Promise<void> = Promise.resolve();

    constructor(private readonly bot: Bot) { }

    /** Connections the module needs that are down now. Empty = the module works. */
    getMissingConnections(moduleName: string): ConnectionName[] {
        return this.bot.connections.missing(this.RegisteredModules.get(moduleName)?.requires ?? []);
    }

    /** A module is paused while any connection it needs is down. */
    isPaused(moduleName: string): boolean {
        return this.getMissingConnections(moduleName).length > 0;
    }

    /**
     * Whether the module may handle something Discord has just sent.
     * The state of Discord is left out on purpose: after a reconnect the
     * missed events are replayed before the connection is reported as resumed.
     */
    canReceive(moduleName: string): boolean {
        return this.getMissingConnections(moduleName).every(name => name === "discord");
    }

    /** Logs which modules a lost or recovered connection affects. Called by the Bot. */
    logConnectionChange(name: ConnectionName) {
        if (!this.started) return;
        const affected = Array.from(this.RegisteredModules.values()).filter(module => module.requires.includes(name));
        const paused = affected.filter(module => this.isPaused(module.name)).map(module => module.name);
        const working = affected.filter(module => !this.isPaused(module.name)).map(module => module.name);
        if (paused.length > 0) this.bot.logger.warn("[ModuleManager] Paused: " + paused.join(", "));
        if (working.length > 0) this.bot.logger.info("[ModuleManager] Resumed: " + working.join(", "));
    }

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
        const requires = this.RegisteredModules.get(moduleName)?.requires ?? [];
        const ctx = {
            bot,
            client: bot.client,
            db: bot.db,
            logger: bot.logger,
            settings: bot.settings,
            events: new ModuleEvents(bot.events, () => this.canReceive(moduleName)),
            interactions: bot.interactions,
            connections: bot.connections,
            tasks: bot.tasks.forModule(moduleName, requires),
            whenOnline: (run, needed = requires) => (...args) => {
                const missing = bot.connections.missing(needed);
                if (missing.length > 0) {
                    bot.logger.debug(`[ModuleManager] ${moduleName}: scheduled run skipped, no ${missing.join(", ")}`);
                    return;
                }
                (async () => run(...args))().catch(error => {
                    bot.connections.reportFailure(error);
                    bot.logger.error("[ModuleManager] Scheduled run failed, Module: " + moduleName);
                    bot.logger.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
                });
            },
            moduleName,
        } as ModuleContext;
        ctx.reactions = bot.reactions.forModule(moduleName, ctx);
        return ctx;
    }

    /**
     * Starts every registered module once: its commands are registered in the
     * InteractionManager and its `execute` function is called. A module that
     * is paused at that moment is executed later, by {@link startWaiting}.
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
            const ctx = this.createContext(name);
            this.contexts.set(name, ctx);
            this.registerModuleCommands(module, ctx);
            this.waiting.add(name);
        }
        await this.startWaiting();

        if (this.waiting.size > 0) {
            logger.warn("[ModuleManager] Waiting for a connection: " + Array.from(this.waiting).join(", "));
        }
    }

    /** Executes the modules that have not run yet and now have their connections. */
    startWaiting(): Promise<void> {
        return this.starting = this.starting.then(async () => {
            for (const name of Array.from(this.waiting)) {
                if (this.isPaused(name)) continue;
                this.waiting.delete(name);
                await this.executeModule(name);
            }
        });
    }

    private async executeModule(name: string) {
        const logger = this.bot.logger;
        logger.info("[ModuleManager] Starting Module " + name);
        try {
            this.executed.add(name);
            await this.RegisteredModules.get(name)!.execute(this.contexts.get(name)!);
        } catch (error) {
            this.bot.connections.reportFailure(error);
            logger.error("[ModuleManager] Module Error: " + name);
            logger.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
        }
    }

    /** Runs the stop code of every module that was executed. Called by `bot.stop()`. */
    async stopModules() {
        this.waiting.clear();
        await Promise.all(Array.from(this.executed).map(async (name) => {
            try {
                await this.RegisteredModules.get(name)!.stop?.(this.contexts.get(name)!);
            } catch (error) {
                this.bot.logger.error("[ModuleManager] Error while stopping Module: " + name);
                this.bot.logger.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
            }
        }));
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
