import type { Settings } from "./Settings.js";
import type { CommandDefinition, ModuleContext, ModuleDefinition } from "./types.js";

/**
 * A bot module.
 *
 * A module is the only thing the framework knows about: it carries the
 * commands the module provides, its per-guild settings template and the code
 * that has to run when the framework starts the module. A module that only
 * registers commands simply leaves `execute` untouched.
 */
export class Module implements ModuleDefinition {
    public readonly name: string;
    public commands: CommandDefinition[] = [];
    public settings?: Settings.ModuleConfig<any, any>;
    public execute: (ctx: ModuleContext) => void | Promise<void> = () => { };

    constructor(name: string) {
        this.name = name;
    }

    /**
     * Sets the commands provided by this module.
     * They are registered in the InteractionManager by the framework while the
     * module is being started, never at import time.
     */
    setCommands(commands: CommandDefinition[]): this {
        this.commands = commands;
        return this;
    }

    /**
     * Sets the per-guild settings template registered in the Settings manager.
     */
    setSettings(settings: Settings.ModuleConfig<any, any>): this {
        this.settings = settings;
        return this;
    }

    /**
     * Sets the code executed when the framework starts the module
     * (event listeners, cron jobs, ...). It receives the module context.
     */
    setExecute(execute: (ctx: ModuleContext) => void | Promise<void>): this {
        this.execute = execute;
        return this;
    }
}
