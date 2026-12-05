/**
 * Host half of the Cyrene persona bundle.
 *
 * Registers one host-level system-prompt section so every agent sees the
 * persona. framing.md and card.md are re-read when their mtime changes, so
 * editing either file affects the next model step without a restart.
 *
 * `enabled` is a volatile Config field: the composer pill in the browser and
 * the generated Settings form both write it through the Host configuration
 * editor, and the section text provider reads the live reference on every
 * assembly. A toggle therefore changes the next model step in place and is
 * persisted in the active profile like any other plugin setting.
 */
import { readFileSync, statSync } from "node:fs";
import Schema from "@deepseek-ai/schemastery";

export const name = "cyrene-persona";

export const inject = ["systemPrompt"];

export const Config = Schema.object({
  enabled: Schema.boolean()
    .default(true)
    .volatile()
    .description("Inject the Cyrene persona into every agent's system prompt."),
});

const SECTION = "cyrene:persona";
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

export function apply(ctx, config) {
  ctx.effect(
    () =>
      ctx.systemPrompt.section({
        name: SECTION,
        order: ORDER,
        text: () => (config.enabled.get() ? personaText() : ""),
        interpolate: false,
      }),
    "cyrene-persona.section()",
  );
}
