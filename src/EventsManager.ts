import { Client, Events } from "discord.js";
import type { Logger } from "./logger.js";

type Task = (...args: any[]) => unknown;

/**
 * One client listener per discord.js event, fanning out to every task the
 * modules registered. A task that throws (or rejects) is logged and does not
 * stop the remaining tasks.
 */
export class EventsManager {
    private readonly client: Client;
    private readonly logger: Logger;
    private readonly events: Map<string, Task[]> = new Map();

    constructor(client: Client, logger: Logger) {
        this.client = client;
        this.logger = logger;
    }

    /**
     * Sets up a client listener for every event of the discord.js `Events` enum.
     * Called once by the Bot.
     */
    setEventListeners() {
        for (const eventName of Object.values(Events)) {
            if (this.events.has(eventName)) continue;

            this.logger.debug("[EventsManager] Set event listener: " + eventName);
            this.events.set(eventName, []);
            this.client.on(eventName as string, (...args) => this.doEventTasks(eventName, args));
        }
    }

    private doEventTasks(eventName: string, args: unknown[]) {
        const tasks = this.events.get(eventName);
        if (!tasks || tasks.length === 0) return;

        for (const execute of tasks) {
            try {
                const result = execute(...args);
                if (result instanceof Promise) {
                    result.catch((error) => this.logTaskError(eventName, error));
                }
            } catch (error) {
                this.logTaskError(eventName, error);
            }
        }
    }

    private logTaskError(eventName: string, error: unknown) {
        this.logger.error(`[EventsManager] Task of event ${eventName} failed`);
        this.logger.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
    }

    /**
     * Adds a new task to the specified event(s).
     * @param events - The name of the event or an array of event names.
     * @param task - The function to be executed when the event is triggered.
     */
    public addEventTask(events: Events | Events[], task: Task) {
        const names = Array.isArray(events) ? events : [events];

        for (const name of names) {
            const tasks = this.events.get(name);
            if (tasks) {
                tasks.push(task);
                this.logger.info("[EventsManager] Event: " + name + " task added");
            } else {
                this.logger.error("[EventsManager] Event: " + name + " doesn't exist");
            }
        }
    }
}

/** The events manager as a module sees it (`ctx.events`). */
export class ModuleEvents {
    constructor(private readonly manager: EventsManager, private readonly canReceive: () => boolean) { }

    /**
     * Adds a new task to the specified event(s). Events that arrive while the
     * module is paused are skipped, not replayed later.
     */
    addEventTask(events: Events | Events[], task: Task) {
        this.manager.addEventTask(events, (...args) => {
            if (this.canReceive()) return task(...args);
        });
    }
}
