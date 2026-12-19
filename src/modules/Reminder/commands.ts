import { CommandDefinition } from "../../types/module.js";
import reminder from "./Commands/reminder.js";
import reminders from "./Commands/reminders.js";

const commands: CommandDefinition[] = [reminder, reminders];

export default commands;
