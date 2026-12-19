import { Events } from "discord.js";
import Module from "../../includes/Module.class.js";
import EventsManager from "../../core/EventsManager.js";
import logger from "../../services/logger/index.js";

import NotifierSettings from "./Services/settings.js";
import { MessageDeleteNotice, MessageBulkDeleteNotice, MemberRemoved, VoiceStateChange } from "./Services/notify.js";

const NotifierModule = new Module("Notifier")
    .setSettings(NotifierSettings)
    .setExecute(() => {
        logger.info("[Notifier] module loaded");
        EventsManager.addEventTask(Events.MessageDelete, (message) => MessageDeleteNotice(message));
        EventsManager.addEventTask(Events.MessageBulkDelete, (messages, channel) => MessageBulkDeleteNotice(messages, channel));
        EventsManager.addEventTask(Events.VoiceStateUpdate, (oldState, newState) => VoiceStateChange(oldState, newState));
        EventsManager.addEventTask(Events.GuildMemberRemove, (member) => MemberRemoved(member));
    });

export default NotifierModule;
