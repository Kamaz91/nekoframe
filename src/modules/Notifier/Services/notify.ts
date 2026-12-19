import Client from "../../../core/Connection.js";
import { settingsManager } from "../../../core/Settings.js";
import { EmbedBuilder, Message, GuildChannel, Collection, VoiceState, GuildMember, ColorResolvable, AttachmentBuilder, Attachment, Embed } from "discord.js";
import Logger from "../../../services/logger/index.js";
import moment from "moment";
import { downloadFile } from "../../../utils/imageDownload.js";

const AllowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif", "image/bmp", "image/tiff", "text/plain", "text/plain; charset=utf-8"];

export async function MessageDeleteNotice(Message: Message) {
    if (!Message.guildId) return;
    if (!settingsManager.hasGuild(Message.guildId)) return;
    processAndSendMessage(Message, false).catch((e) => Logger.error("[Notifier] MessageDeleteNotice error: " + e));
}

export async function MessageBulkDeleteNotice(Messages: Collection<string, Message>, Channel: GuildChannel) {
    if (!settingsManager.hasGuild(Channel.guildId)) return;
    for (const [, msg] of Messages) {
        processAndSendMessage(msg, true).catch((e) => Logger.error("[Notifier] MessageBulkDeleteNotice error: " + e));
    }
}

export async function VoiceStateChange(OldState: VoiceState, NewState: VoiceState) {
    const guildId = OldState.guild.id;
    if (!settingsManager.hasGuild(guildId)) return;

    try {
        const guildData = await settingsManager.getModule(guildId, "Notifier").getData();
        if (!guildData.voiceChange.channelId) return;

        const LogsChannel = Client.channels.resolve(guildData.voiceChange.channelId);
        if (!LogsChannel?.isTextBased()) return;

        let data: { author: GuildMember; action: string; channel: string; color: ColorResolvable };
        if (OldState.channelId == null) {
            data = { author: NewState.member, action: "Joined", channel: `<#${NewState.channel.id}>`, color: [79, 214, 38] };
        } else if (NewState.channelId && OldState.channelId) {
            data = { author: NewState.member, action: "Switched", channel: `From <#${OldState.channel.id}> To <#${NewState.channel.id}>`, color: [33, 108, 198] };
        } else {
            data = { author: OldState.member, action: "Left", channel: `<#${OldState.channel.id}>`, color: [214, 44, 38] };
        }

        const embed = new EmbedBuilder()
            .setColor(data.color)
            .setAuthor({ name: data.author.displayName, iconURL: data.author.displayAvatarURL() })
            .addFields({ name: data.action, value: data.channel })
            .setTimestamp();

        if (LogsChannel.isSendable()) {
            LogsChannel.send({ embeds: [embed] }).catch((e) => Logger.error("[Notifier] VoiceStateChange send error: " + JSON.stringify(e)));
        }
    } catch (error) {
        Logger.error("[Notifier] VoiceStateChange error");
        Logger.error(error);
    }
}

export async function MemberRemoved(Member: GuildMember) {
    const guildId = Member.guild.id;
    if (!settingsManager.hasGuild(guildId)) return;

    try {
        const guildData = await settingsManager.getModule(guildId, "Notifier").getData();
        if (!guildData.guildLeft.channelId && guildData.guildLeft.usersDM.length === 0) return;

        const left = moment(new Date());
        const join = moment(Member.joinedAt);
        const duration = moment.duration(left.diff(join));
        const timestring =
            `Joined: ${join.format("DD/MM/YYYY, HH:mm:ss")}\n` +
            `Spent: ${duration.years()} Years, ${duration.months()} Months, ${duration.days()} Days, ${duration.hours()} Hours, ${duration.minutes()} Minutes, ${duration.seconds()} Seconds`;

        const embed = new EmbedBuilder()
            .setTimestamp()
            .setAuthor({ name: Member.displayName + "#" + Member.user.discriminator, iconURL: Member.displayAvatarURL() })
            .setThumbnail(Member.guild.iconURL())
            .setDescription("**Left** " + Member.guild.name)
            .addFields({ name: "Time", value: timestring })
            .setFooter({ text: "User Id: " + Member.id })
            .setColor([214, 44, 38]);

        if (guildData.guildLeft.channelId) {
            const LogsChannel = Client.channels.resolve(guildData.guildLeft.channelId);
            if (LogsChannel?.isTextBased() && LogsChannel.isSendable()) {
                LogsChannel.send({ embeds: [embed] }).catch((e) => Logger.error("[Notifier] MemberRemoved channel send error: " + JSON.stringify(e)));
            }
        }

        for (const recipientId of guildData.guildLeft.usersDM) {
            Member.guild.members.resolve(recipientId)?.send({ embeds: [embed] }).catch((e) => Logger.error("[Notifier] MemberRemoved DM error: " + JSON.stringify(e)));
        }
    } catch (error) {
        Logger.error("[Notifier] MemberRemoved error");
        Logger.error(error);
    }
}

async function processAndSendMessage(Message: Message, isBulk: boolean) {
    if (!Message.guildId) return;

    try {
        const guildData = await settingsManager.getModule(Message.guildId, "Notifier").getData();
        if (!guildData.messageDelete.channelId) return;

        const LogsChannel = Client.channels.resolve(guildData.messageDelete.channelId);
        if (!LogsChannel?.isTextBased()) return;

        let attachments: AttachmentBuilder[] = [];
        if (Message.attachments.size > 0) {
            attachments = await composeAttachments(Message.attachments).catch((err) => {
                Logger.error("[Notifier] composeAttachments error: " + err);
                return [];
            });
        }

        const embed = new EmbedBuilder()
            .setAuthor({ name: Message.member?.displayName + " [" + Message.author.username + " #" + Message.author.discriminator + "]", iconURL: Message.author.displayAvatarURL() })
            .setDescription(`**${isBulk ? "Bulk " : ""}Deleted in** <#${Message.channel.id}>`)
            .setColor([214, 44, 38])
            .setTimestamp(Message.createdAt)
            .setFooter({ text: "User Id: " + Message.author.id });

        if (Message.attachments.size > 0) {
            let i = 1;
            embed.addFields({ name: "Attachments:", value: Message.attachments.map((el) => `${i++}: ` + el.contentType).join("\n") });
        }
        if (Message.embeds.length > 0) {
            embed.addFields({ name: "Embeds count:", value: Message.embeds.length.toString() });
        }
        if (Message.content.length > 0) {
            embed.addFields({ name: "Message:", value: Message.content });
        }

        if (LogsChannel.isSendable()) {
            LogsChannel.send({ embeds: [embed, ...Message.embeds], files: attachments }).catch((e) => Logger.error("[Notifier] processAndSendMessage send error: " + JSON.stringify(e)));
        }
    } catch (error) {
        Logger.error("[Notifier] processAndSendMessage error");
        Logger.error(error);
    }
}

async function composeAttachments(attachments: Collection<string, Attachment>): Promise<AttachmentBuilder[]> {
    const tasks: Promise<{ data: Buffer; name: string }>[] = [];
    for (const [, attachment] of attachments) {
        if (AllowedTypes.includes(attachment.contentType)) {
            tasks.push((async () => ({ name: attachment.name, data: await downloadFile(attachment.url) }))());
        }
    }
    const results = await Promise.allSettled(tasks);
    return results
        .filter((r): r is PromiseFulfilledResult<{ data: Buffer; name: string }> => r.status === "fulfilled")
        .map((r) => new AttachmentBuilder(r.value.data, { name: r.value.name }));
}
