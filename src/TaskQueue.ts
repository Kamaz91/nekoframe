import type { ConnectionManager, ConnectionName } from "./ConnectionManager.js";
import type { Logger } from "./logger.js";

export interface TaskOptions {
    /** Shown in the logs. */
    name?: string;
    /**
     * How long the task stays worth doing, in ms. While a connection is down
     * the task waits in the queue at most this long. Default: 0 - never
     * queued, dropped when it cannot run right away.
     */
    ttl?: number;
    /** Connections the task needs. Default: those of the module. */
    requires?: ConnectionName[];
    /**
     * Running the task twice does no harm. Only then is it repeated when the
     * connection breaks midway, because it may already have been executed.
     * Default: false.
     */
    idempotent?: boolean;
    /** Gives up on a single run after this many ms. Default: 60000. */
    timeout?: number;
}

export type TaskDropReason = "offline" | "expired" | "overflow" | "stopped";

export type TaskResult<T> =
    | { status: "done", value: T }
    | { status: "failed", error: unknown }
    | { status: "dropped", reason: TaskDropReason };

export interface TaskQueueOptions {
    /** Tasks one module may have waiting. The oldest is dropped above it. Default: 500. */
    maxQueued?: number;
}

interface QueuedTask {
    owner: string;
    name: string;
    run: () => unknown;
    requires: readonly ConnectionName[];
    idempotent: boolean;
    timeout: number;
    expiresAt: number;
    attempts: number;
    notBefore: number;
    resolve: (result: TaskResult<any>) => void;
}

interface Lane {
    tasks: QueuedTask[];
    draining: boolean;
}

class TaskTimeoutError extends Error {
    constructor(ms: number) {
        super(`Task did not finish within ${ms} ms`);
        this.name = "TaskTimeoutError";
    }
}

const DEFAULT_TIMEOUT = 60_000;
const TICK_INTERVAL = 1_000;
const MAX_RETRY_DELAY = 30_000;

/**
 * Runs the tasks of the modules when the connections they need are up, and
 * keeps those with a `ttl` waiting while they are not.
 *
 * With the connections up a task runs immediately. Tasks that had to wait are
 * run one at a time per module, oldest first, so a long outage does not end
 * with a burst. The queue lives in memory: it does not survive a restart.
 */
export class TaskQueue {
    private readonly lanes = new Map<string, Lane>();
    private readonly maxQueued: number;
    private timer: NodeJS.Timeout | null = null;
    private stopped = false;

    constructor(
        private readonly connections: ConnectionManager,
        private readonly logger: Logger,
        options: TaskQueueOptions = {}
    ) {
        this.maxQueued = options.maxQueued ?? 500;
        connections.on("up", () => this.tick());
    }

    /**
     * Runs a task, now or once its connections are back.
     *
     * A task should be a single operation: after a failed connection the whole
     * function is run again. The returned promise never rejects.
     */
    run<T>(owner: string, run: () => T, options: TaskOptions = {}): Promise<TaskResult<Awaited<T>>> {
        return new Promise(resolve => {
            const task: QueuedTask = {
                owner,
                name: options.name ?? "task",
                run,
                requires: options.requires ?? ["database", "discord"],
                idempotent: options.idempotent ?? false,
                timeout: options.timeout ?? DEFAULT_TIMEOUT,
                expiresAt: Date.now() + (options.ttl ?? 0),
                attempts: 0,
                notBefore: 0,
                resolve,
            };

            if (this.stopped) {
                this.drop(task, "stopped");
            } else if (this.connections.missing(task.requires).length === 0) {
                void this.execute(task);
            } else {
                this.enqueue(task);
            }
        });
    }

    /** Number of waiting tasks, of one module or of all. */
    size(owner?: string): number {
        if (owner !== undefined) return this.lanes.get(owner)?.tasks.length ?? 0;
        let size = 0;
        for (const lane of this.lanes.values()) size += lane.tasks.length;
        return size;
    }

    /** Drops every waiting task. Called by `bot.stop()`. */
    stop() {
        this.stopped = true;
        if (this.timer) clearInterval(this.timer);
        this.timer = null;

        const size = this.size();
        if (size > 0) this.logger.warn(`[TaskQueue] Stopped with ${size} waiting task(s), they are lost`);
        for (const lane of this.lanes.values()) {
            for (const task of lane.tasks.splice(0)) this.drop(task, "stopped");
        }
    }

    /** View used by a module (`ctx.tasks`). */
    forModule(moduleName: string, requires: readonly ConnectionName[]): ModuleTasks {
        return new ModuleTasks(this, moduleName, requires);
    }

    private enqueue(task: QueuedTask, front = false) {
        if (this.stopped) return this.drop(task, "stopped");
        if (task.expiresAt <= Date.now()) return this.drop(task, task.attempts > 0 ? "expired" : "offline");

        let lane = this.lanes.get(task.owner);
        if (!lane) {
            lane = { tasks: [], draining: false };
            this.lanes.set(task.owner, lane);
        }
        if (front) {
            lane.tasks.unshift(task);
        } else {
            lane.tasks.push(task);
        }
        if (lane.tasks.length > this.maxQueued) this.drop(lane.tasks.shift()!, "overflow");

        this.timer ??= setInterval(() => this.tick(), TICK_INTERVAL);
    }

    private drop(task: QueuedTask, reason: TaskDropReason) {
        this.logger.debug(`[TaskQueue] ${task.owner}: ${task.name} dropped (${reason})`);
        task.resolve({ status: "dropped", reason });
    }

    /** Removes expired tasks and starts whatever can run. */
    private tick() {
        const now = Date.now();
        for (const [owner, lane] of this.lanes) {
            const expired = lane.tasks.filter(task => task.expiresAt <= now);
            if (expired.length > 0) {
                lane.tasks = lane.tasks.filter(task => task.expiresAt > now);
                this.logger.warn(`[TaskQueue] ${owner}: ${expired.length} waiting task(s) expired`);
                for (const task of expired) this.drop(task, "expired");
            }
            void this.drain(lane);
        }
        if (this.timer && this.size() === 0) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }

    private async drain(lane: Lane) {
        if (lane.draining) return;
        lane.draining = true;
        try {
            while (!this.stopped) {
                const now = Date.now();
                const index = lane.tasks.findIndex(task =>
                    task.expiresAt > now && task.notBefore <= now && this.connections.missing(task.requires).length === 0);
                if (index < 0) return;
                const [task] = lane.tasks.splice(index, 1);
                await this.execute(task);
            }
        } finally {
            lane.draining = false;
        }
    }

    /** Never rejects. */
    private async execute(task: QueuedTask) {
        task.attempts++;
        let timer: NodeJS.Timeout | undefined;
        try {
            const timeout = new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new TaskTimeoutError(task.timeout)), task.timeout);
            });
            const value = await Promise.race([(async () => task.run())(), timeout]);
            task.resolve({ status: "done", value });
        } catch (error) {
            const failure = error instanceof TaskTimeoutError ? "unknown" : this.connections.reportFailure(error);
            const repeatable = failure === "not-sent" || (failure === "unknown" && task.idempotent);

            if (repeatable && !this.stopped && task.expiresAt > Date.now()) {
                task.notBefore = Date.now() + Math.min(TICK_INTERVAL * 2 ** (task.attempts - 1), MAX_RETRY_DELAY);
                this.enqueue(task, true);
                return;
            }
            this.logger.error(`[TaskQueue] ${task.owner}: ${task.name} failed`);
            this.logger.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
            task.resolve({ status: "failed", error });
        } finally {
            clearTimeout(timer);
        }
    }
}

/** The task queue as a module sees it: its tasks need what the module needs. */
export class ModuleTasks {
    constructor(
        private readonly queue: TaskQueue,
        private readonly moduleName: string,
        private readonly requires: readonly ConnectionName[]
    ) { }

    /** See {@link TaskQueue.run}. */
    run<T>(run: () => T, options: TaskOptions = {}): Promise<TaskResult<Awaited<T>>> {
        return this.queue.run(this.moduleName, run, { ...options, requires: options.requires ?? [...this.requires] });
    }

    /** Number of waiting tasks of the module. */
    get size(): number {
        return this.queue.size(this.moduleName);
    }
}
