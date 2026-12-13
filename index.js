/**
 * Host half of the Cyrene persona bundle.
 *
 * The persona is a per-Session opt-in, not a profile-wide switch. The section's
 * text provider reads the Session that the assembly is for, so turning the
 * persona on in one chat changes only that chat's committed system prompt.
 * Another chat that is mid-turn keeps the system prompt it already captured,
 * and its prompt cache stays intact.
 *
 * Where the choice lives: `/cyrene` (bare toggles; the composer pill submits an
 * explicit `on`/`off`) writes the choice into that Session's own log, and
 * `state.js` folds it back out. Resume, replay, and fork therefore agree with
 * the live Session, and a forked chat inherits the choice through its copied
 * prefix. The projection registered below carries the folded value to the
 * browser pill; the profile `enabled` field is only the default for Sessions
 * that never chose.
 *
 * framing.md and card.md are re-read when their mtime changes, so editing either
 * file affects the next model step of every persona-on Session without a
 * restart.
 */
import { readFileSync, statSync } from "node:fs";
import Schema from "@deepseek-ai/schemastery";
import { COMMAND, SECTION, effectiveOf, projectionDefinition, targetOf } from "./state.js";

export const name = "cyrene-persona";

/**
 * `sessionProjections` folds the per-Session choice and carries it to the client
 * pill, and `commands` is the one write path (`/cyrene`). Without them
 * there is no per-Session persona to inject, so the bundle stays inactive
 * instead of silently falling back to a global switch.
 */
export const inject = ["systemPrompt", "sessionProjections", "commands"];

export const Config = Schema.object({
  enabled: Schema.boolean()
    .default(true)
    .volatile()
    .description(
      "Persona default for a Session that never chose one. The composer pill and /cyrene record a per-chat choice instead, so switching one chat never rewrites another chat's system prompt.",
    ),
});

/** Command identity, so a client can recognize the definition it submits. */
const COMMAND_ID = "@local/cyrene-persona";

const ORDER = 5;
const FRAMING = new URL("./framing.md", import.meta.url);
const CARD = new URL("./card.md", import.meta.url);

let cached = "";
let stamp = "";

function personaText() {
  try {
    const next = statSync(FRAMING).mtimeMs + ":" + statSync(CARD).mtimeMs;
    if (next !== stamp) {
      cached =
        readFileSync(FRAMING, "utf8").trimEnd() +
        "\n\n" +
        readFileSync(CARD, "utf8").trimEnd() +
        "\n";
      stamp = next;
    }
  } catch (error) {
    if (!cached)
      console.warn(
        "[cyrene-persona] cannot read persona files:",
        error.message,
      );
  }
  return cached;
}

export async function apply(ctx, config) {
  /**
   * Registration may await, and the section is meaningless without its reader:
   * await it so no assembly can ever observe a half-installed persona.
   */
  const persona = await ctx.sessionProjections.register(
    projectionDefinition(() => config.enabled.get()),
  );

  /** The Session's folded state, or undefined when the fold fails. */
  function stateOf(session) {
    try {
      return persona.stateOf(session);
    } catch (error) {
      console.warn(
        "[cyrene-persona] cannot read this chat's persona state:",
        error?.message ?? error,
      );
      return undefined;
    }
  }

  /** The Session's folded choice, or the profile default when the fold is unreadable. */
  function personaOf(session) {
    if (session === undefined) return config.enabled.get();
    const state = stateOf(session);
    return state === undefined ? config.enabled.get() : effectiveOf(state);
  }

  ctx.systemPrompt.section({
    name: SECTION,
    order: ORDER,
    text: (context) =>
      personaOf(context.agent?.session ?? context.session) ? personaText() : "",
    interpolate: false,
  });

  ctx.commands.register({
    definitionId: COMMAND_ID,
    name: COMMAND,
    description: "Turn the Cyrene persona on or off in this chat",
    handler: ({ agent, rawInput }) => {
      const state = stateOf(agent.session);
      const wanted =
        state === undefined ? undefined : targetOf(state, rawInput);
      if (wanted === undefined)
        return {
          kind: "error",
          text: "Usage: /cyrene on|off (leave the word out to toggle this chat).",
        };
      return {
        kind: "success",
        text: wanted
          ? "The Cyrene persona is on in this chat."
          : "The Cyrene persona is off in this chat.",
      };
    },
  });
}
