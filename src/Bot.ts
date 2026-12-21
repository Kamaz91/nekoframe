import { Client, ClientOptions, Events, GatewayIntentBits, Guild } from "discord.js";
import type { Knex } from "knex";
import { registerCommands, type RegisterCommandsOptions } from "./commands.js";
import { checkConnection, createDatabase, type DatabaseOptions } from "./database.js";
import { EventsManager } from "./EventsManager.js";
import { InteractionManager } from "./InteractionManager.js";
import { createLogger, type Logger, type LoggerOptions } from "./logger.js";
import { runMigrations } from "./migrations.js";
import type { Module } from "./Module.js";
import { ModuleManager } from "./ModuleManager.js";
import { ReactionManager } from "./ReactionManager.js";
import { Settings } from "./Settings.js";

export interface BotOptions {
    /**
     * Discord bot token, or a function resolving it when `start()` is called
     * (for example read from the database).
     */
    token: string | ((db: Knex) => string | Promise<string>);
    /** Gateway intents. */
    intents: ClientOptions["intents"];
    /** Any other discord.js client options. */
    clientOptions?: Omit<ClientOptions, "intents">;
    /** Knex configuration (client "pg"). */
    database: Knex.Config;
    databaseOptions?: DatabaseOptions;
    /** A ready logger, or options to create one. */
    logger?: Logger | LoggerOptions;
    /** Modules registered right away. More can be added with `addModules()` before `start()`. */
    modules?: Module[];
    /** Delays between login attempts, in ms. The last one repeats forever. */
    reconnectDelays?: number[];
    /** Handle SIGINT (graceful stop) and log unhandled rejections. Default: true. */
    handleProcessSignals?: boolean;
    /** Log every discord.js debug message at debug level. Default: true. */
    logClientDebug?: boolean;
}

const DEFAULT_RECONNECT_DELAYS_MS = [5_000, 15_000, 30_000, 60_000, 120_000, 300_000];

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

function isLogger(value: unknown): value is Logger {
    return typeof value === "object" && value !== null && typeof (value as Logger).info === "function" && typeof (value as Logger).log === "function";
}

/**
 * The framework's entry point. Constructing a Bot creates the client, the
 * database handle and every manager, but connects nothing: that happens in
 * {@link start}.
 */
export class Bot {
    public readonly client: Client;
    public readonly db: Knex;
    public readonly logger: Logger;
    public readonly settings: Settings.Manager;
    public readonly events: EventsManager;
    public readonly interactions: InteractionManager;
    public readonly reactions: ReactionManager;
    public readonly modules: ModuleManager;

    private readonly options: BotOptions;
    private stopping = false;

    constructor(options: BotOptions) {
        this.options = options;
        this.logger = isLogger(options.logger) ? options.logger : createLogger(options.logger as LoggerOptions | undefined);
        this.client = new Client({ ...options.clientOptions, intents: options.intents ?? [GatewayIntentBits.Guilds] });
        this.db = createDatabase(options.database, this.logger, options.databaseOptions);
        this.settings = new Settings.Manager(this.db, this.logger);
        this.events = new EventsManager(this.client, this.logger);
        this.interactions = new InteractionManager(this.client, this.logger);
        this.reactions = new ReactionManager(this.client, this.logger, this.settings);
        this.modules = new ModuleManager(this);

        this.events.setEventListeners();
        this.reactions.attach();
        this.setClientListeners();

        if (options.modules) {
            this.modules.addModules(options.modules);
        }
    }

    /** Registers modules. Has to be called before `start()`. */
    addModules(modules: Module[]): this {
        this.modules.addModules(modules);
        return this;
    }

    /** Every registered module, in registration order. */
    getModules(): Module[] {
        return Array.from(this.modules.RegisteredModules.values());
    }

    /**
     * Checks the database, resolves the token and logs in (retrying forever
     * with back-off). Modules are started once the client is ready.
     */
    async start(): Promise<void> {
        if (this.options.handleProcessSignals ?? true) {
            this.setProcessListeners();
        }

        const database = await checkConnection(this.db);
        if (database.status) {
            this.logger.info("[Database] " + database.message);
        } else {
            this.logger.error("[Database] ERROR while connecting to database");
            this.logger.error(database.message);
        }

        const token = typeof this.options.token === "function"
            ? await this.options.token(this.db)
            : this.options.token;

        if (!token) {
            throw new Error("Bot token is empty");
        }

        await this.loginWithRetry(token);
    }

    /** Disconnects from Discord and closes the database pool. */
    async stop(): Promise<void> {
        this.stopping = true;
        await this.client.destroy();
        await this.db.destroy();
        this.logger.info("Bot stopped");
    }

    /**
     * Registers the application commands of every registered module (REST
     * only, no login needed).
     */
    registerCommands(options: RegisterCommandsOptions): Promise<void> {
        return registerCommands(this.getModules(), options);
    }

    /** Runs the framework's migrations and the given directories. */
    migrate(directories: string[] = []) {
        return runMigrations(this.db, directories);
    }

    private async loginWithRetry(token: string) {
        const delays = this.options.reconnectDelays?.length ? this.options.reconnectDelays : DEFAULT_RECONNECT_DELAYS_MS;
        let attempt = 0;

        while (!this.stopping) {
            try {
                await this.client.login(token);
                return;
            } catch (error: any) {
                const delay = delays[Math.min(attempt, delays.length - 1)];
                attempt++;
                this.logger.error(`Login failed (attempt ${attempt}): ${error?.message ?? error}`);
                this.logger.info(`Retrying in ${delay / 1000}s...`);
                await sleep(delay);

                // Destroy the client before retrying so a fresh WS connection is made.
                try { await this.client.destroy(); } catch { }
            }
        }
    }

    private async initGuild(guild: Pick<Guild, "id">) {
        this.settings.ensureGuildModules(guild.id);
        await this.settings.loadGuildData(guild.id);
    }

    private setClientListeners() {
        const client = this.client;
        const logger = this.logger;

        client.once(Events.ClientReady, async (readyClient) => {
            logger.info("Connected!");
            logger.info("[Settings] Initializing guild modules...");
            try {
                const guilds = await readyClient.guilds.fetch();
                await Promise.all(Array.from(guilds.values()).map(guild => this.initGuild(guild)));
                logger.info(`[Settings] Initialized ${guilds.size} guilds.`);
            } catch (error) {
                logger.error("[Settings] Error during guild initialization");
                logger.error(String(error));
            }

            await this.modules.startModules();

            logger.info("************************************");
            logger.info("*   Bot is ready and operational   *");
            logger.info("************************************");
        });

        client.on(Events.GuildCreate, (guild) => {
            logger.info(`[Settings] New guild joined: ${guild.id}`);
            this.initGuild(guild).catch(error => logger.error(`[Settings] Error initializing guild ${guild.id}: ${error}`));
        });

        client.on("shardReconnecting", (id) => logger.info(`Shard ${id} reconnecting...`));
        client.on("shardResume", (id, replayed) => logger.info(`Shard ${id} resumed (${replayed} events replayed).`));
        client.on("shardDisconnect", (event, id) => logger.warn(`Shard ${id} disconnected — code ${event.code}.`));
        client.on("shardError", (error, id) => logger.error(`Shard ${id} WebSocket error: ${error.message}`));
        client.on("error", (error) => logger.error(`Discord client error: ${error.message}`));

        if (this.options.logClientDebug ?? true) {
            client.on("debug", (message) => logger.debug(message));
        }
    }

    private setProcessListeners() {
        process.once("SIGINT", () => {
            this.logger.info("Caught SIGINT.");
            this.stop().finally(() => process.exit(0));
        });

        // Prevent unhandled rejections (e.g. DNS failure during login) from crashing the process.
        process.on("unhandledRejection", (reason) => {
            this.logger.error("Unhandled promise rejection:");
            this.logger.error(reason instanceof Error ? (reason.stack ?? reason.message) : String(reason));
        });
    }
}

/** Creates a Bot. Same as `new Bot(options)`. */
export function createBot(options: BotOptions): Bot {
    return new Bot(options);
}
