import Client from "./Connection.js";
import { Events } from "discord.js";

import logger from "../services/logger/index.js";
import { Database, Disconnect } from '../services/database/index.js';

import process from "process"
import ModuleManager from "./ModuleManager.js";
import "./EventsManager.js";
import "./InteractionManager.js"

import Config from "./Config.js";

import EnabledModules from "../EnabledModules.js";

// Modules have to be known before the client is ready: registering a module
// also registers its settings template. Commands and module code are started
// later by ModuleManager.ExecuteModules().
ModuleManager.addModules(EnabledModules);

const RECONNECT_DELAYS_MS = [5_000, 15_000, 30_000, 60_000, 120_000, 300_000];

Client.on(Events.ClientReady, () => {
    ModuleManager.setConfigReadyListener(Config);
    logger.info('Connected!');
});
Client.on('shardReconnecting', (id) => {
    logger.info(`Shard ${id} reconnecting...`);
});
Client.on('shardResume', (id, replayed) => {
    logger.info(`Shard ${id} resumed (${replayed} events replayed).`);
});
Client.on('shardDisconnect', (event, id) => {
    logger.warn(`Shard ${id} disconnected — code ${event.code}.`);
});
Client.on('shardError', (error, id) => {
    logger.error(`Shard ${id} WebSocket error: ${error.message}`);
});
Client.on('error', error => {
    logger.error(`Discord client error: ${error.message}`);
});
Client.on('debug', message => {
    logger.debug(message);
});

process.on("SIGINT", () => {
    logger.info("Caught SIGINT.");
    Disconnect();
    Client.destroy();
    process.exit(0);
});

// Prevent unhandled rejections (e.g. DNS failure during login) from crashing the process.
process.on("unhandledRejection", (reason) => {
    logger.error("Unhandled promise rejection:");
    logger.error(String(reason));
});

/*client.on('message', message => {
    var guildchan = '';
    if (message.guild && message.channel) {
        guildchan = ` @ ${message.guild.name} -> #${message.channel.name}`;
    }

    logger.info(`${message.author.username + guildchan}: ${message.content}`);
});*/

export async function login() {
    const token = await GetToken();
    await loginWithRetry(token);
}

async function loginWithRetry(token: string) {
    let attempt = 0;

    while (true) {
        try {
            await Client.login(token);
            return;
        } catch (error: any) {
            const delay = RECONNECT_DELAYS_MS[Math.min(attempt, RECONNECT_DELAYS_MS.length - 1)];
            attempt++;
            logger.error(`Login failed (attempt ${attempt}): ${error?.message ?? error}`);
            logger.info(`Retrying in ${delay / 1000}s...`);
            await sleep(delay);

            // Destroy the client before retrying so a fresh WS connection is made.
            try { Client.destroy(); } catch {}
        }
    }
}

function sleep(ms: number) {
    return new Promise<void>(resolve => setTimeout(resolve, ms));
}

async function GetToken() {
    var query = await Database()
        .from("api_tokens")
        .select("*")
        .where({ token_type: "discord" })
        .first();

    if (!query) {
        logger.error("Cant login to discord");
        logger.error(">token is empty");
        throw new Error("Database Query Error");
    }
    return query.token;
}

export { Client };