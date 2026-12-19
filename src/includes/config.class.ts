import logger from "../services/logger/index.js";
import client from "../core/Connection.js";
import { Events } from "discord.js";
import EventEmitter from "events";

interface State {
    state: "initial" | "loading" | "loaded" | "updating";
    isLoaded: boolean;
}

/**
 * Readiness gate of the bot core.
 *
 * Per-guild module data lives in the Settings manager - this class only tracks
 * when the client is ready, so the ModuleManager knows when modules may be
 * started.
 */
export default class Config extends EventEmitter {
    public state: State;

    private readyQueue: Function[];

    constructor() {
        super();
        this.readyQueue = new Array;
        this.state = { state: "initial", isLoaded: false };

        this.on("config-updated", () => {
            if (this.readyQueue.length) {
                logger?.info("Config: Executing tasks queue size:" + this.readyQueue.length);
                while (this.readyQueue.length) this.readyQueue.shift()?.();
            }
        });

        client.once(Events.ClientReady, async () => {
            this.setState("loading", false);
            logger?.info("Config: Loading Settings");

            // GET ids of all connected guilds
            let Guilds = await client.guilds.fetch();
            let GuildsKeys: string[] = Array.from(Guilds.keys());
            logger?.info("Config: Guilds List: " + GuildsKeys);

            this.emit('config-updated');
            this.emit('config-ready');
            this.setState("loaded", true);
        });
    }

    setState(state: State["state"], isLoaded: boolean) {
        this.state = {
            state: state,
            isLoaded: isLoaded
        }
    }

    /**
     * Runs the task once the core is ready, or queues it until then.
     */
    whenReady(task: Function) {
        if (this.state.isLoaded) {
            logger?.info("Config: Task executed");
            task();
        } else {
            logger?.info("Config: Task added to queue");
            this.readyQueue.push(task);
        }
    }
}
