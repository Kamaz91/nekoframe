import { ApplicationCommandType, REST, RESTPostAPIApplicationCommandsJSONBody, Routes } from "discord.js";
import type { Module } from "./Module.js";

export interface RegisterCommandsOptions {
    /** Bot token used for the REST call. */
    token: string;
    /** Application (client) id. */
    clientId: string;
    /** Register in a single guild instead of globally (instant, handy for testing). */
    guildId?: string;
    /** Where the list of registered commands is printed. Default: console.log. */
    log?: (line: string) => void;
}

/**
 * Collects the registration payload of every command provided by the modules.
 * Component only interactions (buttons, modals, select menus) carry no
 * registration data and are skipped.
 */
export function collectCommands(modules: Module[], log?: (line: string) => void): RESTPostAPIApplicationCommandsJSONBody[] {
    const commands: RESTPostAPIApplicationCommandsJSONBody[] = [];

    for (const module of modules) {
        for (const command of module.commands) {
            if (!command.registration) continue;

            const definitions = Array.isArray(command.registration) ? command.registration : [command.registration];
            for (const definition of definitions) {
                log?.(describeCommand(module.name, definition));
                commands.push(definition);
            }
        }
    }

    return commands;
}

function describeCommand(moduleName: string, cmd: RESTPostAPIApplicationCommandsJSONBody) {
    const typeLabel = cmd.type === ApplicationCommandType.Message ? "ContextMenu(Message)"
        : cmd.type === ApplicationCommandType.User ? "ContextMenu(User)"
            : "SlashCommand";
    const subcommands = ("options" in cmd ? cmd.options : undefined)
        ?.filter(o => o.type === 1 || o.type === 2)
        .map(o => `  • /${cmd.name} ${o.name}`)
        .join("\n");
    const description = "description" in cmd && cmd.description ? ` — ${cmd.description}` : "";
    return `[+] [${moduleName}] ${typeLabel}: /${cmd.name}${description}${subcommands ? "\n" + subcommands : ""}`;
}

/**
 * Registers (overwrites) the application commands of the given modules.
 * Uses REST only - no gateway connection is opened.
 */
export async function registerCommands(modules: Module[], options: RegisterCommandsOptions) {
    const log = options.log ?? console.log;
    const rest = new REST({ version: "10" }).setToken(options.token);
    const body = collectCommands(modules, log);

    const route = options.guildId
        ? Routes.applicationGuildCommands(options.clientId, options.guildId)
        : Routes.applicationCommands(options.clientId);

    log(`Started refreshing ${body.length} application (/) command(s)${options.guildId ? ` in guild ${options.guildId}` : ""}.`);
    await rest.put(route, { body });
    log("Successfully reloaded application (/) commands.");
}
