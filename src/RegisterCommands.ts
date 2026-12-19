import "./core/env.js";
import { ApplicationCommandType, REST, Routes, RESTPostAPIApplicationCommandsJSONBody } from 'discord.js';
import EnabledModules from "./EnabledModules.js";

/**
 * Collects the registration payload of every command provided by the enabled
 * modules. Component only interactions (buttons, modals, select menus) carry no
 * registration data and are skipped.
 */
function collectCommands() {
    const commands: RESTPostAPIApplicationCommandsJSONBody[] = new Array();

    for (const module of EnabledModules) {
        for (const command of module.commands) {
            if (!command.registration) continue;

            const definitions = Array.isArray(command.registration) ? command.registration : [command.registration];
            for (const definition of definitions) {
                logCommand(module.name, definition);
                commands.push(definition);
            }
        }
    }

    return commands;
}

function logCommand(moduleName: string, cmd: RESTPostAPIApplicationCommandsJSONBody) {
    const typeLabel = cmd.type === ApplicationCommandType.Message ? 'ContextMenu(Message)'
        : cmd.type === ApplicationCommandType.User ? 'ContextMenu(User)'
            : 'SlashCommand';
    const subcommands = ('options' in cmd ? cmd.options : undefined)
        ?.filter(o => o.type === 1 || o.type === 2)
        .map(o => `  • /${cmd.name} ${o.name}`)
        .join('\n');
    console.log(`[+] [${moduleName}] ${typeLabel}: /${cmd.name}${'description' in cmd && cmd.description ? ` — ${cmd.description}` : ''}${subcommands ? '\n' + subcommands : ''}`);
}

(async () => {
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_KEY);
    const commands = collectCommands();

    try {
        console.log('Started refreshing application (/) commands.');
        // Register Global
        await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: commands });
        console.log('Successfully reloaded application (/) commands.');
    } catch (error) {
        console.error(error);
    }

    // Importing the modules opens the database pool, so the process has to be
    // closed explicitly.
    process.exit(0);
})();

/**
// Register Guild Command
const PFAcommands = [
    {
        name: 'nusit',
        description: 'Nushit! null00',
    },
];
await rest.put(Routes.applicationGuildCommands(CLIENT_ID, "166913928746500097"), { body: PFAcommands });
 */
