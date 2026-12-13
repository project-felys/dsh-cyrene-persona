/**
 * Per-Session persona state: pure folds and validators over the Session log,
 * kept apart from the Cordis half so they can be exercised without a Host.
 *
 * The Session log is the only input. `/cyrene` (bare toggles, `on`/`off` sets)
 * is recorded by the command runtime as a `command/run` → `command/done` pair —
 * existing durable event types, so a Session stays readable even if this bundle
 * is removed later — and the fold turns the last successful pair into that
 * Session's choice. Nothing in `applyEvent` reads plugin memory, so resume,
 * replay, and fork all agree with the live Session, and a forked chat inherits
 * the choice through its copied event prefix.
 *
 * The profile default (`Config.enabled`) enters only through
 * {@link initialState}: the state a Session folds from carries the default that
 * was live when the Session's projection was first built. Changing the default
 * therefore governs new chats instead of rewriting the committed system prompt
 * of every chat that never chose.
 * @module cyrene-persona/state
 */

/** System-prompt section name the Host registers. */
export const SECTION = "cyrene:persona";

/** Client-visible projection key carrying one Session's effective choice. */
export const PROJECTION = "cyrene-persona";

/** Slash command that records a Session's choice. */
export const COMMAND = "cyrene";

/**
 * Persona state of one Session.
 * @typedef {object} PersonaState
 * @property {boolean | null} explicit - Choice recorded in this log, or null while the Session never chose.
 * @property {boolean} base - Profile default captured when the fold started.
 * @property {{ commandId: string, wanted: boolean } | null} running - Run whose outcome has not settled yet.
 */

/**
 * State for a Session with no persona command yet.
 * @param {boolean} defaultEnabled - Profile default for Sessions that never choose.
 * @returns {PersonaState} The initial state.
 */
export function initialState(defaultEnabled) {
  return { explicit: null, base: defaultEnabled === true, running: null };
}

/**
 * Effective persona state of one Session.
 * @param {PersonaState} state - Folded Session state.
 * @returns {boolean} Whether the persona belongs in this Session's system prompt.
 */
export function effectiveOf(state) {
  return state.explicit ?? state.base;
}

/**
 * Target a command word selects.
 * @param {PersonaState} state - State just before the command runs, so a bare word toggles.
 * @param {string} rawInput - Text after the command name, separator whitespace included.
 * @returns {boolean | undefined} The target, or undefined for a word that is not a persona switch.
 */
export function targetOf(state, rawInput) {
  const word = rawInput.trim().toLowerCase();
  if (word === "on") return true;
  if (word === "off") return false;
  if (word === "") return !effectiveOf(state);
  return undefined;
}

/**
 * One-event transition of the persona projection.
 * @param {PersonaState} state - State covering every earlier event.
 * @param {{ type: string, data: any }} event - Next committed Session event.
 * @returns {PersonaState} The next state; the same reference when the event is not the persona's.
 */
export function applyEvent(state, event) {
  if (event.type === "command/run") {
    if (event.data?.name !== COMMAND) return state;
    const wanted = targetOf(state, event.data.args ?? "");
    // A word this fold cannot read settles as an error; nothing to remember.
    if (wanted === undefined) return state;
    return { ...state, running: { commandId: event.data.commandId, wanted } };
  }
  if (event.type === "command/done") {
    const running = state.running;
    if (running === null || event.data?.commandId !== running.commandId) return state;
    if (event.data.kind !== "success") return { ...state, running: null };
    return { ...state, explicit: running.wanted, running: null };
  }
  return state;
}

/**
 * Structural stand-in for the projection's `stateSchema`.
 *
 * `@deepseek-ai/dsh-session-projection` declares the seam as a Zod type but only
 * calls `parse`, and this bundle carries no Zod of its own; an object that
 * checks exactly the shape {@link applyEvent} writes serves the persisted-cache
 * acceptance gate without pulling a second validator into the Host. A rejected
 * row is discarded and the Session folds from `init`.
 */
export const stateSchema = {
  parse(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value))
      throw new TypeError("cyrene-persona: state is not an object");
    const { explicit, base, running } = value;
    if (explicit !== null && typeof explicit !== "boolean")
      throw new TypeError("cyrene-persona: state.explicit is not a boolean or null");
    if (typeof base !== "boolean")
      throw new TypeError("cyrene-persona: state.base is not a boolean");
    if (running === undefined)
      throw new TypeError("cyrene-persona: state.running is missing");
    if (running === null) return { explicit, base, running: null };
    if (
      typeof running !== "object" ||
      Array.isArray(running) ||
      typeof running.commandId !== "string" ||
      typeof running.wanted !== "boolean"
    )
      throw new TypeError("cyrene-persona: state.running is not a settled command");
    return { explicit, base, running: { commandId: running.commandId, wanted: running.wanted } };
  },
};

/**
 * Structural stand-in for the projection's `wire.viewSchema`.
 *
 * The view is one primitive, so the live drive's `Object.is` comparison already
 * suppresses publications for unchanged state; this only guards the wire value.
 */
export const viewSchema = {
  parse(value) {
    if (typeof value !== "boolean")
      throw new TypeError("cyrene-persona: view is not a boolean");
    return value;
  },
};

/** The projection definition this bundle registers, minus the profile default. */
export function projectionDefinition(defaultEnabled) {
  return {
    key: PROJECTION,
    stateVersion: 1,
    stateSchema,
    init: () => initialState(defaultEnabled()),
    apply: applyEvent,
    wire: { viewSchema, view: effectiveOf },
  };
}
