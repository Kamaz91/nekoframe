import type {
    AnySelectMenuInteraction, AutocompleteInteraction, ButtonInteraction, ChannelSelectMenuInteraction,
    ChatInputCommandInteraction, Client, CommandInteraction, ContextMenuCommandInteraction,
    MentionableSelectMenuInteraction, MessageComponentInteraction, MessageContextMenuCommandInteraction,
    ModalSubmitInteraction, RESTPostAPIApplicationCommandsJSONBody, RoleSelectMenuInteraction, Snowflake,
    StringSelectMenuInteraction, UserContextMenuCommandInteraction, UserSelectMenuInteraction
} from "discord.js";
import type { Knex } from "knex";
import type { Bot } from "./Bot.js";
import type { ConnectionManager, ConnectionName } from "./ConnectionManager.js";
import type { ModuleEvents } from "./EventsManager.js";
import type { InteractionManager } from "./InteractionManager.js";
import type { InteractionObject } from "./InteractionObject.js";
import type { Logger } from "./logger.js";
import type { ModuleReactions } from "./ReactionManager.js";
import type { Settings } from "./Settings.js";
import type { ModuleTasks } from "./TaskQueue.js";

export type GuildId = Snowflake | string;

/** Every interaction type the InteractionManager dispatches. */
export type ManagerInteractionTypes =
    AnySelectMenuInteraction |
    AutocompleteInteraction |
    ButtonInteraction |
    ChatInputCommandInteraction |
    ChannelSelectMenuInteraction |
    CommandInteraction |
    ContextMenuCommandInteraction |
    MentionableSelectMenuInteraction |
    MessageComponentInteraction |
    MessageContextMenuCommandInteraction |
    ModalSubmitInteraction |
    RoleSelectMenuInteraction |
    StringSelectMenuInteraction |
    UserSelectMenuInteraction |
    UserContextMenuCommandInteraction;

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
 * Everything the framework hands over to a module when it is started, and to
 * every interaction handler of that module.
 */
export interface ModuleContext {
    bot: Bot;
    client: Client;
    db: Knex;
    logger: Logger;
    settings: Settings.Manager;
    /** Event tasks; those registered here are skipped while the module is paused. */
    events: ModuleEvents;
    interactions: InteractionManager;
    /** Reaction listeners; everything registered here belongs to this module. */
    reactions: ModuleReactions;
    /** State of the database and Discord connections. */
    connections: ConnectionManager;
    /** Runs work that needs a connection, optionally waiting for it. */
    tasks: ModuleTasks;
    /**
     * Wraps a function so that it does nothing while the module is paused.
     * Meant for cron jobs and timers, which run without any event.
     * @param requires - connections needed by this function, when it needs others than the module.
     */
    whenOnline<Args extends unknown[]>(run: (...args: Args) => unknown, requires?: ConnectionName[]): (...args: Args) => void;
    /** Name of the module the context belongs to. */
    moduleName: string;
}

/**
 * Everything a module hands over to the framework.
 */
export interface ModuleDefinition {
    /** Unique module name. */
    name: string;
    /** Commands registered by the framework while the module is being started. */
    commands: CommandDefinition[];
    /** Per-guild settings template, registered in the Settings manager. */
    settings?: Settings.ModuleConfig<any, any>;
    /** Runs when the framework starts the module (event listeners, cron jobs, ...). */
    execute: (ctx: ModuleContext) => void | Promise<void>;
    /** Runs when the bot stops, before it disconnects. */
    stop?: (ctx: ModuleContext) => void | Promise<void>;
    /** Connections the module cannot work without. */
    requires: ConnectionName[];
}

/** Handler of an interaction (or of one of its subcommands). */
export type InteractionExecutable<T> = (interaction: T, id?: Snowflake, ctx?: ModuleContext) => Promise<void>;
