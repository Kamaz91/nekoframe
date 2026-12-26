import {
    Client, Events, GatewayIntentBits, GuildMember, IntentsBitField, Message, MessageReaction, Routes,
    type Channel, type Snowflake, type User
} from "discord.js";
import type { Logger } from "./logger.js";
import type { Settings } from "./Settings.js";
import type { ModuleContext } from "./types.js";

/**
 * - `add` - a user added a reaction
 * - `remove` - a user removed their reaction
 * - `removeAll` - every reaction was removed from the message (no user, no emoji)
 * - `removeEmoji` - every reaction of one emoji was removed from the message (no user)
 */
export type ReactionEventType = "add" | "remove" | "removeAll" | "removeEmoji";

/** Why a listener stopped listening. */
export type ReactionListenerEndReason = "removed" | "expired" | "limit" | "messageDeleted" | "channelDeleted";

export interface ReactionEmoji {
    /** Custom emoji id, `null` for a unicode emoji. */
    id: Snowflake | null;
    /** Unicode character(s) or the custom emoji's name. */
    name: string | null;
    animated: boolean;
}

/**
 * One reaction event, built straight from the gateway packet. It carries only
 * ids, so it works for messages that are not cached; everything else is
 * fetched on demand.
 */
export interface ReactionEvent {
    type: ReactionEventType;
    client: Client;
    guildId: Snowflake | null;
    /** Channel or thread id. */
    channelId: Snowflake;
    messageId: Snowflake;
    /** `null` for `removeAll` and `removeEmoji`. */
    userId: Snowflake | null;
    /** `null` for `removeAll`. */
    emoji: ReactionEmoji | null;
    /** Normalized key the `emojis` option is matched against: custom emoji id or unicode name. */
    emojiKey: string | null;
    /** Author of the message (only `add` events of guild messages). */
    messageAuthorId: Snowflake | null;
    /** Super reaction. */
    burst: boolean;
    /** Member who reacted (only `add` events in a guild; taken from the packet, may be `null`). */
    member: GuildMember | null;

    fetchChannel(): Promise<Channel | null>;
    fetchMessage(): Promise<Message>;
    fetchUser(): Promise<User | null>;
    fetchMember(): Promise<GuildMember | null>;
    /** The reaction on the (fetched) message; `null` when nobody reacts with this emoji any more. */
    fetchReaction(): Promise<MessageReaction | null>;
    /** Removes this user's reaction (the one that triggered the event) from the message. */
    removeUserReaction(): Promise<void>;
}

export type ReactionHandler = (event: ReactionEvent, listener: ReactionListener) => unknown;

export interface ReactionListenerOptions {
    /**
     * Scope. Give at most one level; the most specific one wins:
     * `messageId` > `channelId` > `guildId`. None = every reaction the bot sees.
     * `channelId` can be a thread id - a thread is a channel.
     */
    messageId?: Snowflake;
    channelId?: Snowflake;
    guildId?: Snowflake;
    /** With `channelId`: also listen in threads created under that channel. Default: false. */
    includeThreads?: boolean;

    /** Event types to listen for. Default: `["add"]`. */
    events?: ReactionEventType[];
    /**
     * Only these emojis: unicode (`"👍"`), custom emoji id (`"123..."`),
     * `"name:id"` or `"<:name:id>"`. Default: every emoji.
     */
    emojis?: string[];
    /**
     * Only reactions of these users. Events without a user (`removeAll`,
     * `removeEmoji`) never pass a user or role filter.
     */
    userIds?: Snowflake[];
    /**
     * Only reactions of guild members with these roles (never in DMs).
     * Combined with `userIds`, both have to match.
     */
    roleIds?: Snowflake[];
    /** `any` (default): at least one of `roleIds`; `all`: every one of them. */
    roleMatch?: "any" | "all";
    /** Ignore reactions of bots. Default: true. */
    ignoreBots?: boolean;
    /** Ignore reactions of this bot. Default: true (also when `ignoreBots` is false). */
    ignoreSelf?: boolean;
    /**
     * Run only when the owning module is enabled in the guild (per-guild
     * settings). Has no effect in DMs or for a module without a settings
     * template. Default: false.
     */
    requireModuleEnabled?: boolean;
    /** Any extra condition; the handler runs only when it returns true. */
    filter?: (event: ReactionEvent) => boolean | Promise<boolean>;

    /** Remove the listener after the first call. Default: false. */
    once?: boolean;
    /** Remove the listener after this many calls. */
    maxCalls?: number;
    /** Remove the listener after this many ms. */
    expiresIn?: number;
    /**
     * Remove the listener when its message (or channel/thread) is deleted.
     * Default: true.
     */
    removeOnDelete?: boolean;
    /** Called once when the listener stops listening, whatever the reason. */
    onEnd?: (reason: ReactionListenerEndReason, listener: ReactionListener) => void;

    /** The code to run. */
    handler: ReactionHandler;
}

/** Options of the `on*` helpers: everything but the scope and the handler. */
export type ReactionHelperOptions = Omit<ReactionListenerOptions, "messageId" | "channelId" | "guildId" | "handler">;

/** Options of `onUser`: the scope may still be narrowed (e.g. `guildId`). */
export type ReactionUserOptions = Omit<ReactionListenerOptions, "userIds" | "handler">;

/** Options of `onRole`: the scope may still be narrowed (e.g. `channelId`). */
export type ReactionRoleOptions = Omit<ReactionListenerOptions, "roleIds" | "handler">;

type ScopeKind = "message" | "channel" | "guild" | "global";

let nextListenerId = 1;

/** A registered listener. Keep it to remove the listener later. */
export class ReactionListener {
    public readonly id: number;
    /** Name of the module that registered it, if any. */
    public readonly moduleName: string | null;
    /** Context of that module, if any. */
    public readonly ctx: ModuleContext | null;
    public readonly options: Readonly<ReactionListenerOptions>;
    public readonly scope: ScopeKind;
    public readonly scopeId: Snowflake | null;
    public readonly createdAt = Date.now();
    public calls = 0;

    /** @internal */
    readonly emojiKeys: Set<string> | null;
    /** @internal */
    readonly userIds: Set<Snowflake> | null;
    /** @internal */
    readonly roleIds: Snowflake[] | null;
    /** @internal */
    readonly events: Set<ReactionEventType>;
    /** @internal */
    timer: NodeJS.Timeout | null = null;

    private ended = false;

    constructor(
        private readonly manager: ReactionManager,
        options: ReactionListenerOptions,
        owner: { moduleName: string, ctx?: ModuleContext } | null
    ) {
        this.id = nextListenerId++;
        this.options = options;
        this.moduleName = owner?.moduleName ?? null;
        this.ctx = owner?.ctx ?? null;

        if (options.messageId) {
            this.scope = "message";
            this.scopeId = options.messageId;
        } else if (options.channelId) {
            this.scope = "channel";
            this.scopeId = options.channelId;
        } else if (options.guildId) {
            this.scope = "guild";
            this.scopeId = options.guildId;
        } else {
            this.scope = "global";
            this.scopeId = null;
        }

        this.emojiKeys = options.emojis?.length ? new Set(options.emojis.map(normalizeEmojiInput)) : null;
        this.userIds = options.userIds?.length ? new Set(options.userIds) : null;
        this.roleIds = options.roleIds?.length ? [...new Set(options.roleIds)] : null;
        this.events = new Set(options.events?.length ? options.events : ["add"]);
    }

    get active(): boolean {
        return !this.ended;
    }

    /** Stops listening. */
    remove(): void {
        this.manager.remove(this);
    }

    /** @internal */
    end(reason: ReactionListenerEndReason): boolean {
        if (this.ended) return false;
        this.ended = true;
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        return true;
    }
}

/** Raw gateway reaction packet, all four event types. */
interface RawReactionData {
    user_id?: Snowflake;
    channel_id: Snowflake;
    message_id: Snowflake;
    guild_id?: Snowflake;
    member?: any;
    emoji?: { id: Snowflake | null, name: string | null, animated?: boolean };
    message_author_id?: Snowflake;
    burst?: boolean;
}

interface UserLookup {
    isBot(): Promise<boolean>;
    roles(): Promise<Set<Snowflake> | null>;
}

const PACKET_EVENT_TYPES: Record<string, ReactionEventType> = {
    MESSAGE_REACTION_ADD: "add",
    MESSAGE_REACTION_REMOVE: "remove",
    MESSAGE_REACTION_REMOVE_ALL: "removeAll",
    MESSAGE_REACTION_REMOVE_EMOJI: "removeEmoji",
};

/** Strips variation selectors, so `❤️` and `❤` are the same emoji. */
function normalizeUnicode(name: string): string {
    return name.replace(/\uFE0F/g, "");
}

/** Turns any accepted emoji notation into the key events are matched by. */
export function normalizeEmojiInput(emoji: string): string {
    const trimmed = emoji.trim();
    const custom = trimmed.match(/^<?a?:?[\w~]+:(\d{17,21})>?$/);
    if (custom) return custom[1];
    if (/^\d{17,21}$/.test(trimmed)) return trimmed;
    return normalizeUnicode(trimmed);
}

function errorText(error: unknown): string {
    return error instanceof Error ? (error.stack ?? error.message) : String(error);
}

/**
 * Collects reaction listeners of every module and dispatches reaction events
 * to them. A listener is bound to a message, a channel/thread, a guild or to
 * everything, and filtered by event type, emoji, user, bots, module state or
 * any custom condition.
 *
 * It reads the raw gateway packets, so reactions on messages that are not
 * cached (e.g. after a restart) are delivered without enabling partials.
 * Needs the `GuildMessageReactions` (and/or `DirectMessageReactions`) intent.
 */
export class ReactionManager {
    private readonly byMessage = new Map<Snowflake, Set<ReactionListener>>();
    private readonly byChannel = new Map<Snowflake, Set<ReactionListener>>();
    private readonly byGuild = new Map<Snowflake, Set<ReactionListener>>();
    private readonly global = new Set<ReactionListener>();
    private readonly all = new Map<number, ReactionListener>();
    /** Channel listeners that also listen in child threads. */
    private threadListeners = 0;
    private intentWarned = false;

    constructor(
        private readonly client: Client,
        private readonly logger: Logger,
        private readonly settings?: Settings.Manager
    ) { }

    /** Hooks into the client. Called once by the Bot. */
    attach() {
        this.client.on(Events.Raw, (packet: { t?: string, d?: any }) => {
            if (!packet?.t) return;

            const type = PACKET_EVENT_TYPES[packet.t];
            if (type) {
                this.dispatch(type, packet.d).catch(error => {
                    this.logger.error("[ReactionManager] Dispatch failed");
                    this.logger.error(errorText(error));
                });
                return;
            }

            switch (packet.t) {
                case "MESSAGE_DELETE":
                    this.onMessagesDeleted([packet.d.id]);
                    break;
                case "MESSAGE_DELETE_BULK":
                    this.onMessagesDeleted(packet.d.ids ?? []);
                    break;
                case "CHANNEL_DELETE":
                case "THREAD_DELETE":
                    this.onChannelDeleted(packet.d.id);
                    break;
            }
        });
    }

    // ------------------------------------------------------------------ registration

    /**
     * Registers a listener.
     * @param owner - Module that owns it (set automatically by `ctx.reactions`).
     */
    listen(options: ReactionListenerOptions, owner: { moduleName: string, ctx?: ModuleContext } | null = null): ReactionListener {
        if (typeof options?.handler !== "function") {
            throw new TypeError("[ReactionManager] listen(): handler must be a function");
        }
        this.warnAboutIntents();

        const listener = new ReactionListener(this, options, owner);
        this.all.set(listener.id, listener);

        switch (listener.scope) {
            case "message": this.addToIndex(this.byMessage, listener.scopeId!, listener); break;
            case "channel": this.addToIndex(this.byChannel, listener.scopeId!, listener); break;
            case "guild": this.addToIndex(this.byGuild, listener.scopeId!, listener); break;
            case "global": this.global.add(listener); break;
        }
        if (listener.scope === "channel" && options.includeThreads) this.threadListeners++;

        if (options.expiresIn && options.expiresIn > 0) {
            listener.timer = setTimeout(() => this.end(listener, "expired"), options.expiresIn);
            listener.timer.unref?.();
        }

        this.logger.debug(`[ReactionManager] Listener #${listener.id} added (${listener.scope}${listener.scopeId ? " " + listener.scopeId : ""}${owner ? ", module " + owner.moduleName : ""})`);
        return listener;
    }

    /** Listens for reactions on one message. */
    onMessage(messageId: Snowflake, handler: ReactionHandler, options: ReactionHelperOptions = {}) {
        return this.listen({ ...options, messageId, handler });
    }

    /** Listens for reactions on every message of a channel (optionally with its threads). */
    onChannel(channelId: Snowflake, handler: ReactionHandler, options: ReactionHelperOptions = {}) {
        return this.listen({ ...options, channelId, handler });
    }

    /** Listens for reactions on every message of a thread. */
    onThread(threadId: Snowflake, handler: ReactionHandler, options: Omit<ReactionHelperOptions, "includeThreads"> = {}) {
        return this.listen({ ...options, channelId: threadId, handler });
    }

    /** Listens for reactions on every message of a guild. */
    onGuild(guildId: Snowflake, handler: ReactionHandler, options: ReactionHelperOptions = {}) {
        return this.listen({ ...options, guildId, handler });
    }

    /** Listens for every reaction the bot sees. */
    onAny(handler: ReactionHandler, options: ReactionHelperOptions = {}) {
        return this.listen({ ...options, handler });
    }

    /** Listens for reactions of one or more users (everywhere, unless the options narrow the scope). */
    onUser(userIds: Snowflake | Snowflake[], handler: ReactionHandler, options: ReactionUserOptions = {}) {
        return this.listen({ ...options, userIds: [userIds].flat(), handler });
    }

    /** Listens for reactions of members with a role (any of the roles, or all with `roleMatch: "all"`). */
    onRole(roleIds: Snowflake | Snowflake[], handler: ReactionHandler, options: ReactionRoleOptions = {}) {
        return this.listen({ ...options, roleIds: [roleIds].flat(), handler });
    }

    /** Removes a listener (by object or id). Returns false if it was not registered. */
    remove(listener: ReactionListener | number): boolean {
        const found = typeof listener === "number" ? this.all.get(listener) : listener;
        if (!found || !this.all.has(found.id)) return false;
        this.end(found, "removed");
        return true;
    }

    /** Removes every listener of a module. Returns how many were removed. */
    removeByModule(moduleName: string): number {
        return this.removeWhere(listener => listener.moduleName === moduleName, "removed");
    }

    /** Removes every listener bound to a message. */
    removeByMessage(messageId: Snowflake): number {
        return this.removeSet(this.byMessage.get(messageId), "removed");
    }

    /** Removes every listener bound to a channel or thread. */
    removeByChannel(channelId: Snowflake): number {
        return this.removeSet(this.byChannel.get(channelId), "removed");
    }

    /** Registered listeners, optionally filtered. */
    getListeners(filter?: (listener: ReactionListener) => boolean): ReactionListener[] {
        const listeners = Array.from(this.all.values());
        return filter ? listeners.filter(filter) : listeners;
    }

    get size(): number {
        return this.all.size;
    }

    /** Module scoped view: listeners registered through it belong to the module. */
    forModule(moduleName: string, ctx?: ModuleContext): ModuleReactions {
        return new ModuleReactions(this, moduleName, ctx);
    }

    // ------------------------------------------------------------------ internals

    private addToIndex(index: Map<Snowflake, Set<ReactionListener>>, key: Snowflake, listener: ReactionListener) {
        let set = index.get(key);
        if (!set) {
            set = new Set();
            index.set(key, set);
        }
        set.add(listener);
    }

    private removeFromIndex(index: Map<Snowflake, Set<ReactionListener>>, key: Snowflake, listener: ReactionListener) {
        const set = index.get(key);
        if (!set) return;
        set.delete(listener);
        if (set.size === 0) index.delete(key);
    }

    private end(listener: ReactionListener, reason: ReactionListenerEndReason) {
        if (!listener.end(reason)) return;

        this.all.delete(listener.id);
        switch (listener.scope) {
            case "message": this.removeFromIndex(this.byMessage, listener.scopeId!, listener); break;
            case "channel": this.removeFromIndex(this.byChannel, listener.scopeId!, listener); break;
            case "guild": this.removeFromIndex(this.byGuild, listener.scopeId!, listener); break;
            case "global": this.global.delete(listener); break;
        }
        if (listener.scope === "channel" && listener.options.includeThreads) this.threadListeners--;

        this.logger.debug(`[ReactionManager] Listener #${listener.id} removed (${reason})`);

        try {
            listener.options.onEnd?.(reason, listener);
        } catch (error) {
            this.logger.error(`[ReactionManager] onEnd of listener #${listener.id} failed`);
            this.logger.error(errorText(error));
        }
    }

    private removeSet(set: Set<ReactionListener> | undefined, reason: ReactionListenerEndReason, onlyRemoveOnDelete = false): number {
        if (!set) return 0;
        let count = 0;
        for (const listener of Array.from(set)) {
            if (onlyRemoveOnDelete && listener.options.removeOnDelete === false) continue;
            this.end(listener, reason);
            count++;
        }
        return count;
    }

    private removeWhere(predicate: (listener: ReactionListener) => boolean, reason: ReactionListenerEndReason): number {
        let count = 0;
        for (const listener of Array.from(this.all.values())) {
            if (!predicate(listener)) continue;
            this.end(listener, reason);
            count++;
        }
        return count;
    }

    private onMessagesDeleted(ids: Snowflake[]) {
        for (const id of ids) {
            this.removeSet(this.byMessage.get(id), "messageDeleted", true);
        }
    }

    private onChannelDeleted(id: Snowflake) {
        this.removeSet(this.byChannel.get(id), "channelDeleted", true);
    }

    private warnAboutIntents() {
        if (this.intentWarned) return;
        this.intentWarned = true;

        const intents = new IntentsBitField(this.client.options.intents);
        if (!intents.has(GatewayIntentBits.GuildMessageReactions) && !intents.has(GatewayIntentBits.DirectMessageReactions)) {
            this.logger.warn("[ReactionManager] Neither GuildMessageReactions nor DirectMessageReactions intent is enabled - no reaction events will arrive");
        }
    }

    /** Parent channel of a thread, from the cache or fetched. */
    private async resolveThreadParent(channelId: Snowflake): Promise<Snowflake | null> {
        let channel: Channel | null | undefined = this.client.channels.cache.get(channelId);
        if (!channel) {
            try {
                channel = await this.client.channels.fetch(channelId);
            } catch {
                return null;
            }
        }
        return channel?.isThread() ? channel.parentId : null;
    }

    private async dispatch(type: ReactionEventType, data: RawReactionData) {
        if (this.all.size === 0 || !data?.message_id) return;

        const candidates: ReactionListener[] = [];
        const collect = (set: Iterable<ReactionListener> | undefined, predicate?: (l: ReactionListener) => boolean) => {
            if (!set) return;
            for (const listener of set) {
                if (listener.events.has(type) && (!predicate || predicate(listener))) candidates.push(listener);
            }
        };

        collect(this.byMessage.get(data.message_id));
        collect(this.byChannel.get(data.channel_id));
        if (data.guild_id) collect(this.byGuild.get(data.guild_id));
        collect(this.global);

        if (this.threadListeners > 0 && data.guild_id) {
            const parentId = this.byChannel.size > 0 ? await this.resolveThreadParent(data.channel_id) : null;
            if (parentId) collect(this.byChannel.get(parentId), listener => listener.options.includeThreads === true);
        }

        if (candidates.length === 0) return;

        const event = this.createEvent(type, data);
        let isBot: Promise<boolean> | null = null;
        let roles: Promise<Set<Snowflake> | null> | null = null;
        const lookup: UserLookup = {
            isBot: () => isBot ??= this.isBotUser(data),
            roles: () => roles ??= this.resolveMemberRoles(data),
        };

        await Promise.all(candidates.map(listener => this.run(listener, event, lookup)));
    }

    private async run(listener: ReactionListener, event: ReactionEvent, lookup: UserLookup) {
        const options = listener.options;
        try {
            if (!listener.active) return;
            if (listener.ctx && !listener.ctx.bot.modules.canReceive(listener.ctx.moduleName)) return;

            if (listener.emojiKeys && (!event.emojiKey || !listener.emojiKeys.has(event.emojiKey))) return;

            if (event.userId) {
                if (listener.userIds && !listener.userIds.has(event.userId)) return;
                if ((options.ignoreSelf ?? true) && event.userId === this.client.user?.id) return;
                if ((options.ignoreBots ?? true) && await lookup.isBot()) return;
                if (listener.roleIds && !this.hasRoles(listener, event.guildId, await lookup.roles())) return;
            } else if (listener.userIds || listener.roleIds) {
                return;
            }

            if (options.requireModuleEnabled && !this.isModuleEnabled(listener, event.guildId)) return;
            if (options.filter && !(await options.filter(event))) return;

            // Re-check: another event may have used up the listener while the filter ran.
            if (!listener.active) return;
            listener.calls++;
            const limit = options.once ? 1 : options.maxCalls;
            if (limit && listener.calls >= limit) this.end(listener, "limit");

            await options.handler(event, listener);
        } catch (error) {
            this.logger.error(`[ReactionManager] Listener #${listener.id}${listener.moduleName ? " of module " + listener.moduleName : ""} failed`);
            this.logger.error(errorText(error));
        }
    }

    private isModuleEnabled(listener: ReactionListener, guildId: Snowflake | null): boolean {
        if (!guildId || !listener.moduleName || !this.settings) return true;
        if (!this.settings.hasGuild(guildId)) return false;
        try {
            return this.settings.isModuleEnabled(guildId, listener.moduleName as any);
        } catch {
            // The module has no settings template - nothing to check.
            return true;
        }
    }

    private hasRoles(listener: ReactionListener, guildId: Snowflake | null, roles: Set<Snowflake> | null): boolean {
        if (!guildId || !roles) return false;
        // @everyone has the guild's id and is not listed in the member's roles.
        const has = (roleId: Snowflake) => roleId === guildId || roles.has(roleId);
        return listener.options.roleMatch === "all" ? listener.roleIds!.every(has) : listener.roleIds!.some(has);
    }

    /** Role ids of the reacting member: from the packet, the cache, or fetched. */
    private async resolveMemberRoles(data: RawReactionData): Promise<Set<Snowflake> | null> {
        if (!data.guild_id || !data.user_id) return null;
        if (Array.isArray(data.member?.roles)) return new Set(data.member.roles);

        const guild = this.client.guilds.cache.get(data.guild_id);
        const cached = guild?.members.cache.get(data.user_id);
        if (cached) return new Set(cached.roles.cache.keys());
        try {
            const fetchedGuild = guild ?? await this.client.guilds.fetch(data.guild_id);
            const member = await fetchedGuild.members.fetch(data.user_id);
            return new Set(member.roles.cache.keys());
        } catch {
            // Not a member any more (e.g. reaction removed after leaving).
            return null;
        }
    }

    private async isBotUser(data: RawReactionData): Promise<boolean> {
        if (!data.user_id) return false;
        if (typeof data.member?.user?.bot === "boolean") return data.member.user.bot;

        const cached = this.client.users.cache.get(data.user_id);
        if (cached) return cached.bot;
        try {
            return (await this.client.users.fetch(data.user_id)).bot;
        } catch {
            return false;
        }
    }

    private createEvent(type: ReactionEventType, data: RawReactionData): ReactionEvent {
        const client = this.client;
        const emoji: ReactionEmoji | null = data.emoji
            ? { id: data.emoji.id ?? null, name: data.emoji.name ?? null, animated: data.emoji.animated ?? false }
            : null;
        const emojiKey = emoji ? (emoji.id ?? (emoji.name ? normalizeUnicode(emoji.name) : null)) : null;
        /** Emoji as the REST API wants it in a route. */
        const emojiRoute = emoji ? (emoji.id ? `${emoji.name}:${emoji.id}` : encodeURIComponent(emoji.name ?? "")) : null;

        let member: GuildMember | null = null;
        if (data.member && data.guild_id) {
            const guild = client.guilds.cache.get(data.guild_id);
            if (guild) {
                try {
                    member = (guild.members as any)._add(data.member) as GuildMember;
                } catch {
                    member = guild.members.cache.get(data.user_id!) ?? null;
                }
            }
        }

        let message: Promise<Message> | null = null;
        const fetchMessage = () => message ??= (async () => {
            const channel = await client.channels.fetch(data.channel_id);
            if (!channel || !channel.isTextBased()) throw new Error(`Channel ${data.channel_id} is not a text channel`);
            return channel.messages.fetch(data.message_id);
        })();

        return {
            type,
            client,
            guildId: data.guild_id ?? null,
            channelId: data.channel_id,
            messageId: data.message_id,
            userId: data.user_id ?? null,
            emoji,
            emojiKey,
            messageAuthorId: data.message_author_id ?? null,
            burst: data.burst ?? false,
            member,

            fetchChannel: () => client.channels.fetch(data.channel_id),
            fetchMessage,
            fetchUser: async () => data.user_id ? client.users.fetch(data.user_id) : null,
            fetchMember: async () => {
                if (member) return member;
                if (!data.guild_id || !data.user_id) return null;
                const guild = await client.guilds.fetch(data.guild_id);
                return guild.members.fetch(data.user_id).catch(() => null);
            },
            fetchReaction: async () => {
                if (!emojiKey) return null;
                const fetched = await fetchMessage();
                return fetched.reactions.cache.find(reaction =>
                    (reaction.emoji.id ?? normalizeUnicode(reaction.emoji.name ?? "")) === emojiKey) ?? null;
            },
            removeUserReaction: async () => {
                if (!data.user_id || !emojiRoute) throw new Error(`A ${type} event has no user reaction to remove`);
                await client.rest.delete(Routes.channelMessageUserReaction(data.channel_id, data.message_id, emojiRoute, data.user_id));
            },
        };
    }
}

/**
 * The reaction manager as a module sees it (`ctx.reactions`): every listener
 * registered here belongs to the module.
 */
export class ModuleReactions {
    constructor(
        private readonly manager: ReactionManager,
        public readonly moduleName: string,
        private readonly ctx?: ModuleContext
    ) { }

    private get owner() {
        return { moduleName: this.moduleName, ctx: this.ctx };
    }

    listen(options: ReactionListenerOptions): ReactionListener {
        return this.manager.listen(options, this.owner);
    }

    onMessage(messageId: Snowflake, handler: ReactionHandler, options: ReactionHelperOptions = {}) {
        return this.listen({ ...options, messageId, handler });
    }

    onChannel(channelId: Snowflake, handler: ReactionHandler, options: ReactionHelperOptions = {}) {
        return this.listen({ ...options, channelId, handler });
    }

    onThread(threadId: Snowflake, handler: ReactionHandler, options: Omit<ReactionHelperOptions, "includeThreads"> = {}) {
        return this.listen({ ...options, channelId: threadId, handler });
    }

    onGuild(guildId: Snowflake, handler: ReactionHandler, options: ReactionHelperOptions = {}) {
        return this.listen({ ...options, guildId, handler });
    }

    onAny(handler: ReactionHandler, options: ReactionHelperOptions = {}) {
        return this.listen({ ...options, handler });
    }

    onUser(userIds: Snowflake | Snowflake[], handler: ReactionHandler, options: ReactionUserOptions = {}) {
        return this.listen({ ...options, userIds: [userIds].flat(), handler });
    }

    onRole(roleIds: Snowflake | Snowflake[], handler: ReactionHandler, options: ReactionRoleOptions = {}) {
        return this.listen({ ...options, roleIds: [roleIds].flat(), handler });
    }

    remove(listener: ReactionListener | number): boolean {
        return this.manager.remove(listener);
    }

    /** Removes every listener of this module. */
    removeAll(): number {
        return this.manager.removeByModule(this.moduleName);
    }

    /** Listeners of this module. */
    getListeners(): ReactionListener[] {
        return this.manager.getListeners(listener => listener.moduleName === this.moduleName);
    }
}
