import logger from "../services/logger/index.js";
import { Client, Events } from "discord.js";

export default class EventsManager {

    private Client: Client;
    private Events: Map<string, Array<Function>>;

    constructor(Client) {
        this.Client = Client;
        this.Events = new Map();
    }

    /**
     * Initializes the event manager by setting up event listeners for all events defined in the Events enum.
     */
    setEventListeners() {
        for (const [, eventName] of Object.entries(Events)) {

            logger.info("Set event listener:" + eventName);

            this.Events.set(eventName, new Array());
            this.Client.on(eventName.toString(), (...args) => {
                this.doEventTasks(eventName, args)
            });
        }
    }

    private doEventTasks(eventName, args) {
        let functions = this.Events.get(eventName);
        // if empty do nothing
        if (functions.length < 0)
            return;
        for (const execute of functions) {
            execute(...args);
        }
    }

    /**
     * Adds a new task to the specified event(s).
     * @param Events - The name of the event or an array of event names.
     * @param newTask - The function to be executed when the event is triggered.
     */
    public addEventTask(Events: Events | Events[], newTask: Function) {
        if (typeof Events !== "object") {
            var arr = new Array();
            arr.push(Events);
            Events = arr;
        }

        for (const name of Events) {
            if (this.Events.has(name)) {
                logger.info("EventManager: Event: " + name + " Task added");
                let tasks = this.Events.get(name);
                tasks.push(newTask);
            } else {
                logger.error("EventManager: Event: " + name + " doesn't exists");
            }
        }
    }
}