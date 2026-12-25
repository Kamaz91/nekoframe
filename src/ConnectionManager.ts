import { Client, Events } from "discord.js";
import EventEmitter from "events";
import type { Knex } from "knex";
import type { Logger } from "./logger.js";

/** Connections the framework watches. */
export type ConnectionName = "database" | "discord";

export interface ConnectionOptions {
    /** Delay between database checks, in ms. Default: 5000. */
    databaseCheckInterval?: number;
    /** A database check taking longer than this counts as failed, in ms. Default: 5000. */
    databaseCheckTimeout?: number;
    /**
     * How long a lost gateway connection is tolerated before Discord counts as
     * down, in ms. Short drops are routine: discord.js reconnects on its own
     * and Discord replays the missed events. Default: 20000.
     */
    discordGracePeriod?: number;
}

/**
 * How a failed operation relates to the connection:
 * - `not-sent` - the connection could not be made, so nothing was executed
 * - `unknown` - the connection broke midway; the operation may have been executed
 */
export type ConnectionFailure = "not-sent" | "unknown";

const NOT_SENT_CODES = new Set([
    "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "ENETUNREACH", "UND_ERR_CONNECT_TIMEOUT",
    // PostgreSQL: starting up / shutting down, too many connections
    "57P03", "53300",
]);
const UNKNOWN_CODES = new Set([
    "ECONNRESET", "EPIPE", "ETIMEDOUT", "ECONNABORTED", "UND_ERR_SOCKET", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT",
    // PostgreSQL: connection terminated by the server
    "57P01", "57P02",
]);

/** Tells whether an error was caused by the connection. `null` = it was not. */
export function getConnectionFailure(error: any): ConnectionFailure | null {
    if (!error || typeof error !== "object") return null;

    const code = String(error.code ?? error.cause?.code ?? "");
    const message = String(error.message ?? "");

    if (NOT_SENT_CODES.has(code) || message.includes("Timeout acquiring a connection")) return "not-sent";
    if (UNKNOWN_CODES.has(code) || code.startsWith("08")) return "unknown";
    if (message.includes("Connection terminated") || message.includes("Client has encountered a connection error")) return "unknown";
    // A discord.js request: aborted on timeout, or a Discord outage.
    if (error.name === "AbortError") return "unknown";
    if (error.name?.startsWith("HTTPError") && error.status >= 500) return "unknown";
    return null;
}

interface ConnectionState {
    up: boolean;
    /** When the state last changed. */
    since: number;
}

/** Failed checks in a row after which a working database counts as down. */
const DATABASE_FAILURE_LIMIT = 2;
const DATABASE_RECHECK_DELAY = 1_000;
const DOWN_REMINDER_INTERVAL = 60_000;

/**
 * Knows whether the database and Discord are reachable.
 * Emits `up` and `down` with the {@link ConnectionName} when it changes.
 */
export class ConnectionManager extends EventEmitter<{ up: [ConnectionName], down: [ConnectionName] }> {
    private readonly states: Record<ConnectionName, ConnectionState> = {
        database: { up: false, since: Date.now() },
        discord: { up: false, since: Date.now() },
    };

    private readonly checkInterval: number;
    private readonly checkTimeout: number;
    private readonly gracePeriod: number;

    private stopped = false;
    private monitoring = false;
    private readonly waiters = new Set<() => void>();

    private query: Promise<unknown> | null = null;
    private checking: Promise<boolean> | null = null;
    private checkTimer: NodeJS.Timeout | null = null;
    private failures = 0;
    private lastReminder = 0;

    private clientReady = false;
    private readonly lostShards = new Set<number>();
    private graceTimer: NodeJS.Timeout | null = null;

    constructor(
        private readonly client: Client,
        private readonly db: Knex,
        private readonly logger: Logger,
        options: ConnectionOptions = {}
    ) {
        super();
        // Every module may listen.
        this.setMaxListeners(0);
        this.checkInterval = options.databaseCheckInterval ?? 5_000;
        this.checkTimeout = options.databaseCheckTimeout ?? 5_000;
        this.gracePeriod = options.discordGracePeriod ?? 20_000;
        this.setClientListeners();
    }

    isUp(name: ConnectionName): boolean {
        return this.states[name].up;
    }

    /** Those of the given connections that are down. */
    missing(names: readonly ConnectionName[]): ConnectionName[] {
        return names.filter(name => !this.states[name].up);
    }

    getStatus(): Record<ConnectionName, Readonly<ConnectionState>> {
        return { database: { ...this.states.database }, discord: { ...this.states.discord } };
    }

    /** Resolves with true once every given connection is up, or with false when the bot stops. */
    async waitFor(...names: ConnectionName[]): Promise<boolean> {
        while (!this.stopped) {
            if (this.missing(names).length === 0) return true;
            await new Promise<void>(resolve => this.waiters.add(resolve));
        }
        return false;
    }

    /** Starts watching the database. Called by `bot.start()`. */
    startMonitoring() {
        if (this.monitoring || this.stopped) return;
        this.monitoring = true;
        // Broken queries of the modules reveal an outage before the next check does.
        this.db.on("query-error", (error) => this.reportFailure(error));
        void this.checkDatabase();
    }

    stop() {
        this.stopped = true;
        if (this.checkTimer) clearTimeout(this.checkTimer);
        if (this.graceTimer) clearTimeout(this.graceTimer);
        this.wake();
    }

    /**
     * Hands over an error caught outside. When the connection caused it, the
     * database is checked right away. Returns what kind of failure it was.
     */
    reportFailure(error: unknown): ConnectionFailure | null {
        const failure = getConnectionFailure(error);
        if (failure && this.monitoring && this.states.database.up) void this.checkDatabase();
        return failure;
    }

    /** Checks the database now. Resolves with the resulting state. */
    checkDatabase(): Promise<boolean> {
        return this.checking ??= this.runDatabaseCheck().finally(() => { this.checking = null; });
    }

    private async runDatabaseCheck(): Promise<boolean> {
        if (this.checkTimer) clearTimeout(this.checkTimer);
        this.checkTimer = null;

        const error = await this.probe();
        if (this.stopped) return this.states.database.up;

        if (!error) {
            this.failures = 0;
            this.setState("database", true);
        } else {
            this.failures++;
            if (this.states.database.up && this.failures >= DATABASE_FAILURE_LIMIT) {
                this.setState("database", false, error);
            } else if (!this.states.database.up && Date.now() - this.lastReminder >= DOWN_REMINDER_INTERVAL) {
                this.lastReminder = Date.now();
                this.logger.error(`[Connections] Waiting for the database: ${error}`);
            }
        }

        if (this.monitoring) {
            const delay = error && this.states.database.up ? DATABASE_RECHECK_DELAY : this.checkInterval;
            this.checkTimer = setTimeout(() => void this.checkDatabase(), delay);
        }
        return this.states.database.up;
    }

    /** Returns the error text, or null when the database answered in time. */
    private async probe(): Promise<string | null> {
        // Waiting for a pooled connection can outlive the timeout. Such a query is
        // reused by the next check, so the checks never pile up in the pool.
        this.query ??= Promise.resolve(this.db.raw("SELECT 1").timeout(this.checkTimeout))
            .finally(() => { this.query = null; });

        let timer: NodeJS.Timeout | undefined;
        const timeout = new Promise<string>(resolve => {
            timer = setTimeout(() => resolve(`no answer within ${this.checkTimeout} ms`), this.checkTimeout);
        });
        try {
            return await Promise.race([this.query.then(() => null, error => error?.message || String(error?.code ?? error)), timeout]);
        } finally {
            clearTimeout(timer);
        }
    }

    private setClientListeners() {
        const client = this.client;

        client.on(Events.ClientReady, () => {
            this.clientReady = true;
            this.updateDiscord();
        });
        const recovered = (id: number) => {
            this.lostShards.delete(id);
            this.updateDiscord();
        };
        client.on(Events.ShardReady, recovered);
        client.on(Events.ShardResume, recovered);

        client.on(Events.ShardReconnecting, (id) => {
            this.lostShards.add(id);
            if (!this.states.discord.up || this.graceTimer) return;
            this.graceTimer = setTimeout(() => {
                this.graceTimer = null;
                this.setState("discord", false, `no gateway connection for ${this.gracePeriod / 1000}s`);
            }, this.gracePeriod);
        });
        // discord.js gave up on this shard (e.g. the token was reset).
        client.on(Events.ShardDisconnect, (event, id) => {
            this.lostShards.add(id);
            this.setState("discord", false, `shard ${id} will not reconnect, code ${event.code}`);
        });
    }

    private updateDiscord() {
        if (!this.clientReady || this.lostShards.size > 0) return;
        if (this.graceTimer) clearTimeout(this.graceTimer);
        this.graceTimer = null;
        this.setState("discord", true);
    }

    private setState(name: ConnectionName, up: boolean, reason = "") {
        const state = this.states[name];
        if (this.stopped || state.up === up) return;

        const seconds = Math.round((Date.now() - state.since) / 1000);
        state.up = up;
        state.since = Date.now();

        if (up) {
            this.logger.info(`[Connections] ${name} is up (after ${seconds}s)`);
        } else {
            this.lastReminder = Date.now();
            this.logger.error(`[Connections] ${name} is down: ${reason}`);
        }
        this.emit(up ? "up" : "down", name);
        this.wake();
    }

    private wake() {
        const waiters = Array.from(this.waiters);
        this.waiters.clear();
        for (const resolve of waiters) resolve();
    }
}
