import { RESTPostAPIApplicationCommandsJSONBody } from "discord.js";
import { InteractionObject } from "../includes/InteractionObject.class.js";
import { Settings } from "../includes/Settings.class.js";
import { ManagerInteractionTypes } from "./core.js";

/**
 * Base shape shared by every per-guild module configuration.
 */
export interface ConfigModule {
    enabled: boolean;
}

/**
 * A single command exported by a module.
 * A command file returns its executable handlers (`interactions`) together with
 * everything Discord needs to register it (`registration`).
 * Component only interactions (buttons, modals, select menus) omit `registration`.
 */
export interface CommandDefinition {
    /** Payload sent to Discord during application command registration. */
    registration?: RESTPostAPIApplicationCommandsJSONBody | RESTPostAPIApplicationCommandsJSONBody[];
    /** Handlers registered in the InteractionManager when the module is started. */
    interactions: Array<InteractionObject<ManagerInteractionTypes>>;
}

/**
 * Everything a module hands over to the bot core.
 */
export interface ModuleDefinition {
    /** Unique module name. */
    name: string;
    /** Commands registered by the core while the module is being started. */
    commands: CommandDefinition[];
    /** Per-guild settings template, registered in the Settings manager. */
    settings?: Settings.ModuleConfig<any, any>;
    /** Runs when the core starts the module (event listeners, cron jobs, ...). */
    execute: () => void | Promise<void>;
}
