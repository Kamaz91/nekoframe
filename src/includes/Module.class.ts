import { CommandDefinition, ModuleDefinition } from "../types/module.js";
import { Settings } from "./Settings.class.js";

/**
 * A bot module.
 *
 * A module is the only thing the core knows about: it carries the commands the
 * module provides, its per-guild settings template and the code that has to run
 * when the core starts the module. A module that only registers commands simply
 * leaves `execute` untouched.
 */
export default class Module implements ModuleDefinition {
    public readonly name: string;
    public commands: CommandDefinition[] = new Array();
    public settings?: Settings.ModuleConfig<any, any>;
    public execute: () => void | Promise<void> = () => { };

    constructor(name: string) {
        this.name = name;
    }

    /**
     * Sets the commands provided by this module.
     * They are registered in the InteractionManager by the core while the module
     * is being started, never at import time.
     * @param commands - list imported from the module's `commands.ts`.
     */
    setCommands(commands: CommandDefinition[]): this {
        this.commands = commands;
        return this;
    }

    /**
     * Sets the per-guild settings template registered in the Settings manager.
     * @param settings - ModuleConfig built in the module's `Services/settings.ts`.
     */
    setSettings(settings: Settings.ModuleConfig<any, any>): this {
        this.settings = settings;
        return this;
    }

    /**
     * Sets the code executed when the core starts the module
     * (event listeners, cron jobs, ...).
     */
    setExecute(execute: () => void | Promise<void>): this {
        this.execute = execute;
        return this;
    }
}
