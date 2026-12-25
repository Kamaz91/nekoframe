/**
 * Registry of every per-guild module configuration.
 *
 * Intentionally empty. A module declares its own entry by augmenting it:
 *
 * ```ts
 * declare module "neko-framework" {
 *     interface ConfigModules {
 *         AutoPurge: AutoPurge;
 *     }
 * }
 * ```
 *
 * The framework never holds a hardcoded list of modules; the registry drives
 * the types of `settings.getModule(guildId, name)`.
 */
export interface ConfigModules { }

export { Bot, createBot, type BotOptions } from "./Bot.js";
export { Module } from "./Module.js";
export { ModuleManager } from "./ModuleManager.js";
export { InteractionObject } from "./InteractionObject.js";
export { InteractionManager } from "./InteractionManager.js";
export { EventsManager, ModuleEvents } from "./EventsManager.js";
export {
    ReactionManager,
    ReactionListener,
    ModuleReactions,
    normalizeEmojiInput,
    type ReactionEvent,
    type ReactionEventType,
    type ReactionEmoji,
    type ReactionHandler,
    type ReactionListenerOptions,
    type ReactionHelperOptions,
    type ReactionUserOptions,
    type ReactionRoleOptions,
    type ReactionListenerEndReason,
} from "./ReactionManager.js";
export {
    ConnectionManager,
    getConnectionFailure,
    type ConnectionFailure,
    type ConnectionName,
    type ConnectionOptions,
} from "./ConnectionManager.js";
export {
    TaskQueue,
    ModuleTasks,
    type TaskDropReason,
    type TaskOptions,
    type TaskQueueOptions,
    type TaskResult,
} from "./TaskQueue.js";
export { Settings } from "./Settings.js";
export { Store } from "./Store.js";
export { createLogger, type Logger, type LoggerOptions, type LogLevelName } from "./logger.js";
export { createDatabase, checkConnection, type DatabaseOptions } from "./database.js";
export { collectCommands, registerCommands, type RegisterCommandsOptions } from "./commands.js";
export { frameworkMigrationsDirectory, migrationsConfig, runMigrations } from "./migrations.js";
export type {
    CommandDefinition,
    ConfigModule,
    GuildId,
    InteractionExecutable,
    ManagerInteractionTypes,
    ModuleContext,
    ModuleDefinition,
} from "./types.js";
