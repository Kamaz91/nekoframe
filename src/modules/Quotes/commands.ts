import { CommandDefinition } from "../../types/module.js";
import quote from "./Commands/quote.js";
import quoteCreate from "./Commands/quoteCreate.js";
import quoteButtons from "./Commands/quoteButtons.js";
import quoteModal from "./Commands/quoteModal.js";

const commands: CommandDefinition[] = [quote, quoteCreate, quoteButtons, quoteModal];

export default commands;
