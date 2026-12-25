import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { Bot, ConnectionManager, InteractionObject, Module, Settings, TaskQueue, getConnectionFailure } from "../build/index.js";

const logger = { log() { }, debug() { }, info() { }, warn() { }, error() { } };
const refused = () => Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
const reset = () => Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" });

/** Stands in for Knex: answers, refuses or hangs. */
class FakeDb extends EventEmitter {
    mode = "up";
    raw() {
        return {
            timeout: () => this.mode === "up" ? Promise.resolve()
                : this.mode === "refused" ? Promise.reject(refused())
                    : new Promise(() => { }),
        };
    }
}

function createConnections(options = {}) {
    const client = new EventEmitter();
    const db = new FakeDb();
    const connections = new ConnectionManager(client, db, logger, { databaseCheckInterval: 20, databaseCheckTimeout: 30, discordGracePeriod: 50, ...options });
    return { client, db, connections };
}

test("database: one failed check is tolerated, a lasting failure is not", async () => {
    const { db, connections } = createConnections();
    connections.startMonitoring();
    assert.equal(await connections.waitFor("database"), true);

    db.mode = "refused";
    await connections.checkDatabase();
    assert.equal(connections.isUp("database"), true);
    await connections.checkDatabase();
    assert.equal(connections.isUp("database"), false);

    db.mode = "up";
    assert.equal(await connections.waitFor("database"), true);
    connections.stop();
});

test("database: a hanging check counts as failed", async () => {
    const { db, connections } = createConnections();
    db.mode = "hang";
    connections.startMonitoring();
    assert.equal(await connections.checkDatabase(), false);
    const waiting = connections.waitFor("database");
    connections.stop();
    assert.equal(await waiting, false);
});

test("discord: a short drop is ignored, a long one and a fatal one are not", async () => {
    const { client, connections } = createConnections();
    client.emit("shardReady", 0);
    assert.equal(connections.isUp("discord"), false);
    client.emit("clientReady");
    assert.equal(connections.isUp("discord"), true);

    client.emit("shardReconnecting", 0);
    await sleep(10);
    client.emit("shardResume", 0, 3);
    await sleep(70);
    assert.equal(connections.isUp("discord"), true);

    client.emit("shardReconnecting", 0);
    client.emit("shardReconnecting", 1);
    await sleep(70);
    assert.equal(connections.isUp("discord"), false);
    client.emit("shardResume", 0, 0);
    assert.equal(connections.isUp("discord"), false);
    client.emit("shardReady", 1);
    assert.equal(connections.isUp("discord"), true);

    client.emit("shardDisconnect", { code: 4004 }, 0);
    assert.equal(connections.isUp("discord"), false);
    connections.stop();
});

test("errors are told apart by whether the operation may have been executed", () => {
    assert.equal(getConnectionFailure(refused()), "not-sent");
    assert.equal(getConnectionFailure(reset()), "unknown");
    assert.equal(getConnectionFailure(Object.assign(new Error("duplicate key"), { code: "23505" })), null);
    assert.equal(getConnectionFailure("text"), null);
});

/** Connections switched by hand. */
class ManualConnections extends EventEmitter {
    down = new Set();
    missing(names) { return names.filter(name => this.down.has(name)); }
    reportFailure(error) { return getConnectionFailure(error); }
    set(name, up) {
        if (up) this.down.delete(name); else this.down.add(name);
        this.emit(up ? "up" : "down", name);
    }
}

test("tasks: run at once, wait in order, expire, or are dropped", async () => {
    const connections = new ManualConnections();
    const queue = new TaskQueue(connections, logger, { maxQueued: 3 });
    const tasks = queue.forModule("Test", ["discord"]);
    assert.deepEqual(await tasks.run(() => 1), { status: "done", value: 1 });

    connections.set("discord", false);
    assert.deepEqual(await tasks.run(() => 1), { status: "dropped", reason: "offline" });
    assert.deepEqual(await tasks.run(() => 1, { requires: ["database"] }), { status: "done", value: 1 });

    const order = [];
    const results = [1, 2, 3, 4].map(number => tasks.run(async () => {
        await sleep(5);
        order.push(number);
    }, { ttl: 60_000 }));
    assert.deepEqual(await results[0], { status: "dropped", reason: "overflow" });
    assert.equal(tasks.size, 3);
    connections.set("discord", true);
    await Promise.all(results);
    assert.deepEqual(order, [2, 3, 4]);

    connections.set("discord", false);
    assert.deepEqual(await tasks.run(() => 1, { ttl: 10 }), { status: "dropped", reason: "expired" });
    const lost = tasks.run(() => 1, { ttl: 60_000 });
    queue.stop();
    assert.deepEqual(await lost, { status: "dropped", reason: "stopped" });
});

test("tasks: repeated only when that is safe", async () => {
    const queue = new TaskQueue(new ManualConnections(), logger);
    const failOnce = (error) => {
        let calls = 0;
        return () => {
            if (++calls === 1) throw error;
            return calls;
        };
    };
    const [notSent, unsafe, safe, noTtl] = await Promise.all([
        queue.run("Test", failOnce(refused()), { ttl: 60_000 }),
        queue.run("Test", failOnce(reset()), { ttl: 60_000 }),
        queue.run("Test", failOnce(reset()), { ttl: 60_000, idempotent: true }),
        queue.run("Test", failOnce(refused())),
    ]);
    assert.deepEqual(notSent, { status: "done", value: 2 });
    assert.equal(unsafe.status, "failed");
    assert.deepEqual(safe, { status: "done", value: 2 });
    assert.equal(noTtl.status, "failed");
    queue.stop();
});

test("settings: an outage neither empties fetched settings nor passes for empty ones", async () => {
    let up = true;
    const db = {
        table: () => ({ where: () => up ? Promise.resolve([{ channel_id: "1" }]) : Promise.reject(refused()) }),
    };
    const config = new Settings.ModuleConfig("Test");
    config.addTables({ tableName: "t", alias: "channels" });
    config.addProcessingFunction(data => ({ channels: data.channels.length }));
    const manager = new Settings.Manager(db, logger);
    manager.addModuleTemplate(config);
    manager.ensureGuildModules("1");
    manager.ensureGuildModules("2");

    const module = manager.getModule("1", "Test");
    assert.deepEqual(await module.getData(), { channels: 1 });
    up = false;
    module.lastFetchTime -= 10 * 60_000;
    assert.deepEqual(await module.getData(), { channels: 1 });
    await assert.rejects(manager.getModule("2", "Test").getData());
});

test("modules: paused without the database, unless they do not need it", async () => {
    const events = [];
    const runs = [];
    const createModule = (name) => new Module(name)
        .setCommands([{ interactions: [new InteractionObject(name.toLowerCase()).setExecutable(async () => { events.push(name + " command"); })] }])
        .setExecute((ctx) => {
            ctx.events.addEventTask("messageCreate", () => events.push(name));
            runs.push(ctx.whenOnline(() => events.push(name + " job")));
        });
    const bot = new Bot({
        token: "x", logger, intents: [], handleProcessSignals: false,
        database: { client: "pg", connection: { host: "127.0.0.1", port: 1 } },
        modules: [createModule("Data"), createModule("Ping").setRequires(["discord"])],
    });
    const { connections } = bot;
    connections.setState("discord", true);
    await bot.modules.startModules();
    assert.equal(runs.length, 1, "Data waits for the database");

    connections.setState("database", true);
    await bot.modules.startWaiting();
    assert.equal(runs.length, 2);

    const replies = [];
    const command = (commandName) => ({
        commandName, isAutocomplete: () => false, isChatInputCommand: () => true,
        reply: async (message) => { replies.push(message.content); },
    });
    const fire = async () => {
        events.length = 0;
        bot.client.emit("messageCreate", {});
        for (const run of runs) run();
        bot.interactions.handleClientInteraction(command("data"));
        bot.interactions.handleClientInteraction(command("ping"));
        await sleep(5);
        return events.slice().sort();
    };
    assert.deepEqual(await fire(), ["Data", "Data command", "Data job", "Ping", "Ping command", "Ping job"]);

    connections.setState("database", false);
    assert.deepEqual(await fire(), ["Ping", "Ping command", "Ping job"]);
    assert.equal(replies.length, 1);

    // Replayed events arrive before the gateway is reported as resumed.
    connections.setState("database", true);
    connections.setState("discord", false);
    assert.deepEqual(await fire(), ["Data", "Data command", "Ping", "Ping command"]);
    await bot.stop();
});
