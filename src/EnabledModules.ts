import Module from "./includes/Module.class.js";

import AutoPurgeModule from "./modules/AutoPurge/index.js";
import AvatarModule from "./modules/Avatar/index.js";
import EmbedFixerModule from "./modules/EmbedFixer/index.js";
import LastFMModule from "./modules/LastFM/index.js";
import LinkChangerModule from "./modules/LinkChanger/index.js";
import MessageCounterModule from "./modules/MessageCounter/index.js";
import ModerationModule from "./modules/Moderation/index.js";
import NotifierModule from "./modules/Notifier/index.js";
import PingModule from "./modules/Ping/index.js";
import QuotesModule from "./modules/Quotes/index.js";
import ReminderModule from "./modules/Reminder/index.js";
import SettingsModule from "./modules/Settings/index.js";

/**
 * Modules loaded by the bot core.
 * Every module registers its own commands, settings template and runtime code,
 * so enabling a module is a matter of adding it to this list.
 */
const EnabledModules: Module[] = [
    AutoPurgeModule,
    AvatarModule,
    EmbedFixerModule,
    LastFMModule,
    LinkChangerModule,
    MessageCounterModule,
    ModerationModule,
    NotifierModule,
    PingModule,
    QuotesModule,
    ReminderModule,
    SettingsModule,
    // TestingModule - work in progress, not loaded
];

export default EnabledModules;
