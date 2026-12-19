/**
 * Registry of every per-guild module configuration.
 *
 * The interface is intentionally empty. A module declares its own entry by
 * augmenting it from its `Services/settings.ts`, so the core never holds a
 * hardcoded list of modules:
 *
 * ```ts
 * declare module "../../../types/config.js" {
 *     interface ConfigModules {
 *         AutoPurge: AutoPurge;
 *     }
 * }
 * ```
 *
 * Only files reachable from `EnabledModules` are part of the compilation, so a
 * module removed from that list also drops out of this registry - and with it
 * out of the completions of `settingsManager.getModule()`.
 */
export interface ConfigModules { }
