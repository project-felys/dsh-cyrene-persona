/**
 * The persona's per-Session fold, exercised without a Host.
 *
 * Run with `node --test test/`.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  COMMAND,
  PROJECTION,
  SECTION,
  applyEvent,
  effectiveOf,
  initialState,
  projectionDefinition,
  stateSchema,
  targetOf,
  viewSchema,
} from "../state.js";

/** Fold a whole log, the way the projection framework does. */
function fold(events, defaultEnabled = false) {
  return events.reduce(applyEvent, initialState(defaultEnabled));
}

/** One `/cyrene <word>` execution as the command runtime records it. */
function command(word, { commandId = "c1", kind = "success" } = {}) {
  return [
    { type: "command/run", data: { commandId, name: COMMAND, args: ` ${word}`, source: { kind: "user" } } },
    { type: "command/done", data: { commandId, kind } },
  ];
}

test("identities are stable", () => {
  assert.equal(SECTION, "cyrene:persona");
  assert.equal(PROJECTION, "cyrene-persona");
  assert.equal(COMMAND, "cyrene");
});

test("a Session that never chose inherits the profile default", () => {
  assert.equal(effectiveOf(initialState(true)), true);
  assert.equal(effectiveOf(initialState(false)), false);
  assert.equal(effectiveOf(fold([])), false);
  assert.equal(effectiveOf(fold([], true)), true);
});

test("one chat's choice does not touch another chat's fold", () => {
  const chatA = fold(command("on"));
  const chatB = fold([]);
  assert.equal(effectiveOf(chatA), true);
  assert.equal(effectiveOf(chatB), false);
});

test("/cyrene on and /cyrene off settle the explicit choice", () => {
  assert.equal(effectiveOf(fold(command("on"))), true);
  assert.equal(effectiveOf(fold(command("off"), true)), false);
  assert.equal(fold(command("on")).explicit, true);
});

test("verbatim args, case, and stray whitespace are tolerated", () => {
  assert.deepEqual(fold([{ type: "command/run", data: { commandId: "x", name: COMMAND, args: " ON\n" } }]).running, {
    commandId: "x",
    wanted: true,
  });
  assert.equal(targetOf(initialState(false), "\tOff "), false);
});

test("a bare /cyrene toggles the state that is current at that point in the log", () => {
  assert.equal(effectiveOf(fold([...command("on"), ...command("", { commandId: "c2" })])), false);
  assert.equal(effectiveOf(fold([...command("off", { commandId: "c1" }), ...command("", { commandId: "c2" })], true)), true);
});

test("a toggle replays identically from the log (fork and resume agree)", () => {
  const log = [
    ...command("", { commandId: "a" }),
    { type: "user/message", data: {} },
    ...command("", { commandId: "b" }),
    ...command("", { commandId: "c" }),
  ];
  // off → on → off → on
  assert.equal(effectiveOf(fold(log)), true);
  assert.equal(effectiveOf(fold(log)), effectiveOf(fold(log)));
});

test("a failed or aborted run changes nothing", () => {
  const failed = fold(command("on", { kind: "error" }));
  assert.equal(failed.explicit, null);
  assert.equal(failed.running, null);
  assert.equal(effectiveOf(failed), false);
});

test("an unreadable word neither flips the state nor leaves a pending run", () => {
  const state = fold(command("maybe"));
  assert.equal(state.explicit, null);
  assert.equal(state.running, null);
  assert.equal(targetOf(initialState(false), "maybe"), undefined);
});

test("an unfinished run is not a choice", () => {
  const state = fold([
    { type: "command/run", data: { commandId: "z", name: COMMAND, args: " on" } },
  ]);
  assert.equal(state.explicit, null);
  assert.equal(effectiveOf(state), false);
});

test("another command's pairing is ignored", () => {
  const state = fold([
    { type: "command/run", data: { commandId: "p", name: "plan", args: " on" } },
    { type: "command/done", data: { commandId: "p", kind: "success" } },
  ]);
  assert.equal(state.explicit, null);
  assert.equal(state.running, null);
});

test("unrelated and malformed events keep the same reference", () => {
  const state = initialState(false);
  for (const event of [
    { type: "turn/end", data: {} },
    { type: "command/done", data: { commandId: "nope", kind: "success" } },
    { type: "command/run", data: {} },
  ]) assert.equal(applyEvent(state, event), state);
});

test("the persisted-cache schema accepts what the fold writes and rejects the rest", () => {
  for (const state of [
    initialState(false),
    fold(command("on")),
    fold(command("off")),
    stateOfRuns(),
  ]) assert.deepEqual(stateSchema.parse(state), state);

  function stateOfRuns() {
    return fold([{ type: "command/run", data: { commandId: "r", name: COMMAND, args: " on" } }]);
  }

  for (const bad of [
    null,
    [],
    {},
    { explicit: "on", base: false, running: null },
    { explicit: null, base: "off", running: null },
    { explicit: null, base: false, running: { commandId: 1, wanted: true } },
  ]) assert.throws(() => stateSchema.parse(bad), TypeError);
});

test("the wire view is one boolean", () => {
  assert.equal(viewSchema.parse(true), true);
  assert.equal(viewSchema.parse(false), false);
  for (const bad of ["on", null, {}, 1]) assert.throws(() => viewSchema.parse(bad), TypeError);
  // What the Host publishes for a chat equals what that chat's prompt uses.
  const state = fold(command("on"));
  assert.equal(projectionDefinition(() => false).wire.view(state), effectiveOf(state));
});

test("the projection definition reads the default only when a fold starts", () => {
  let live = false;
  const definition = projectionDefinition(() => live);
  const before = definition.init();
  live = true;
  const after = definition.init();
  assert.equal(effectiveOf(before), false);
  assert.equal(effectiveOf(after), true);
  assert.equal(definition.key, PROJECTION);
  assert.equal(definition.stateVersion, 1);
});
