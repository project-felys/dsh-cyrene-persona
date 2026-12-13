/**
 * The browser half's wiring, exercised without a browser: the module loader and
 * React are stubbed, and the slot registrations are driven directly.
 *
 * Run with `node --test`.
 */
import assert from "node:assert/strict";
import test from "node:test";

/** Captured `window.__ModuleLoader__.load` call. */
let loaded;
globalThis.window = { __ModuleLoader__: { load: (options) => { loaded = options } } };

/** Minimal React surface: elements, and hooks the pill calls outside a renderer. */
const React = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
  useState: (initial) => [typeof initial === "function" ? initial() : initial, () => {}],
};
const require = (id) => {
  if (id === "react") return React;
  throw new Error(`unexpected require: ${id}`);
};

await import("../client.js");
const plugin = loaded.factory(require);

/** The `/` source the menu draws from, reachable through the service's roster. */
const menuRows = [
  { name: "compact", description: "压缩以上对话内容" },
  { name: "cyrene", description: "♪ 仅在本会话切换昔涟人格" },
  { name: "cyrene-lookalike", description: "not this one" },
];
const menuSource = {
  trigger: "/",
  name: "command",
  async candidates() {
    return menuRows;
  },
};

/** A client context recording every registration and submitted command line. */
function makeClient() {
  const dictionaries = new Map();
  const injections = [];
  const registrations = [];
  const executed = [];
  const client = {
    executed,
    menuSource,
    /** Settle the next `commands.execute` with this result. */
    reply: { ok: true, value: {} },
    docs: dictionaries,
    registrations,
  };
  client.ctx = {
    effect: (fn) => fn(),
    inputTriggers: { live: { sources: [menuSource] } },
    locale: {
      register(ns, lang, dict) {
        dictionaries.set(`${ns}:${lang}`, dict);
        return () => {};
      },
      /** The bound translator the menu copy resolver reads (active locale: zh). */
      bind: (ns) => (key) => dictionaries.get(`${ns}:zh`)[key] ?? `missing:${key}`,
    },
    remote: {
      commands: {
        async execute(sessionId, line, attachments) {
          executed.push({ sessionId, line, attachments });
          return client.reply;
        },
      },
    },
    slots: {
      inject(name, callback) { injections.push(name); return callback() },
      register(declaration, component) {
        registrations.push({ declaration, component });
        return () => {};
      },
    },
  };
  return client;
}

const client = makeClient();
plugin.apply(client.ctx);

/** Resolve one registered component by its slot. */
function componentAt(name) {
  const found = client.registrations.find((r) => r.declaration.name === name);
  assert.ok(found, `no registration for ${name}`);
  return found.component;
}

/** The pill's dictionary, as the slot's locale seat would bind it. */
const t = (key) => client.docs.get("cyrene-persona:zh")[key] ?? `missing:${key}`;

test("declares the services the pill needs", () => {
  assert.deepEqual(plugin.inject, ["slots", "locale", "remote", "remote.commands", "inputTriggers"]);
});

test("seats the pill in both composer rows and the command row in chat", () => {
  assert.deepEqual(client.registrations.map((r) => r.declaration.name), [
    "conversation.composer.dock",
    "conversation.hero.options",
    "conversation.chat.commandview",
  ]);
  const [dock, hero, command] = client.registrations.map((r) => r.declaration);
  assert.equal(dock.id, "cyrene-persona");
  assert.equal(hero.id, "cyrene-persona");
  // The command row keys by command name, so it replaces only this command's card.
  assert.equal(command.key, "cyrene");
  for (const declaration of [dock, hero, command])
    assert.equal(declaration.locale, "cyrene-persona");
});

test("the slash menu row wears the note, and only that row", async () => {
  const rows = await client.menuSource.candidates({ sessionId: "chat-a" }, { query: "", position: "leading" });
  const cyrene = rows.find((row) => row.name === "cyrene");
  assert.equal(typeof cyrene.icon, "function", "the row gains the icon seat");
  // The menu calls the component with the row glyph size and renders its child.
  assert.equal(cyrene.icon({ size: 14 }).children[0], "♪");
  // Title and description are the plugin's own localized copy, like a built-in row.
  assert.equal(cyrene.label, "昔涟");
  assert.equal(cyrene.description, "本会话开/关，直接输入即切换");
  // Neighbouring rows keep whatever face they had.
  const compact = rows.find((row) => row.name === "compact");
  assert.equal(compact.icon, undefined);
  assert.equal(compact.label, undefined);
  const lookalike = rows.find((row) => row.name === "cyrene-lookalike");
  assert.equal(lookalike.label, undefined);
  assert.equal(lookalike.icon, undefined);
  // The wrapper is installed once: a second pass still yields the same face.
  const again = await client.menuSource.candidates({ sessionId: "chat-a" }, { query: "", position: "leading" });
  assert.equal(again.find((row) => row.name === "cyrene").label, "昔涟");
});

test("a reload re-dresses the row instead of keeping the previous wrapper", async () => {
  const source = client.menuSource;
  const first = source.candidates;
  assert.equal(typeof first[Symbol.for("cyrene-persona/row-base")], "function");

  // A hot swap restarts this plugin, but the command source belongs to another
  // plugin and keeps the wrapper the previous revision installed.
  const reloaded = makeClient();
  plugin.apply(reloaded.ctx);

  const second = source.candidates;
  assert.notEqual(second, first, "the roster now holds the reloaded wrapper");
  // The new wrapper skips the old one: it sits on the pass underneath it.
  assert.notEqual(second[Symbol.for("cyrene-persona/row-base")], first);

  const rows = await second({ sessionId: "chat-a" }, { query: "", position: "leading" });
  const cyrene = rows.find((row) => row.name === "cyrene");
  assert.equal(cyrene.label, "昔涟");
  assert.equal(cyrene.description, "本会话开/关，直接输入即切换");
});

test("a wrapper from an older revision is wrapped once more, not trusted", async () => {
  // The revision that shipped before the base marker leaves a wrapper the
  // reload cannot see through; the row must still take the new face.
  const stale = async () =>
    menuRows.map((row) => (row.name === "cyrene" ? { ...row, icon: () => "old" } : row));
  stale[Symbol.for("cyrene-persona/row")] = true;
  const source = { trigger: "/", name: "command", candidates: stale };
  const fresh = makeClient();
  fresh.ctx.inputTriggers = { live: { sources: [source] } };
  plugin.apply(fresh.ctx);

  const rows = await source.candidates({ sessionId: "chat-a" }, {});
  const cyrene = rows.find((row) => row.name === "cyrene");
  assert.equal(cyrene.label, "昔涟");
  assert.equal(cyrene.description, "本会话开/关，直接输入即切换");
  // The stale wrapper's icon survives: it is the same glyph, drawn by an older
  // revision, and replacing row faces is this filter's only job here.
  assert.equal(typeof cyrene.icon, "function");
});

test("the pill waits for its projection, then submits this chat's command", () => {
  const DockPill = componentAt("conversation.composer.dock");
  assert.equal(DockPill({ t, sessionId: "chat-a", useProjection: () => undefined }), null);

  const off = DockPill({ t, sessionId: "chat-a", useProjection: () => false });
  const offButton = off.children[0];
  assert.equal(offButton.props["aria-pressed"], false);
  assert.match(offButton.props["aria-label"], /本会话关闭/);
  offButton.props.onClick();
  assert.deepEqual(client.executed, [{ sessionId: "chat-a", line: "/cyrene on", attachments: [] }]);

  const HeroPill = componentAt("conversation.hero.options");
  const on = HeroPill({ t, sessionId: "chat-b", useProjection: () => true });
  assert.match(on.children[0].props["aria-label"], /本会话开启/);
  on.children[0].props.onClick();
  assert.deepEqual(client.executed.at(-1), { sessionId: "chat-b", line: "/cyrene off", attachments: [] });
});

test("the command row wears the note and localizes its outcome", () => {
  const CyreneCommandRow = componentAt("conversation.chat.commandview");
  const row = (node) => CyreneCommandRow({ node, t });
  /** The ♪ glyph, the title, and the summary of one row. */
  const parts = (element) => {
    const glyph = element.children[0].children[0];
    const title = element.children[1];
    const summary = element.children[3];
    return { root: element, glyph: glyph.children[0], title: title.children[0], summary: summary.children[0], summaryStyle: summary.props.style };
  };

  const running = parts(row({ args: " on", outcome: null }));
  assert.equal(running.glyph, "♪");
  assert.equal(running.title, "昔涟");
  assert.equal(running.summary, "切换中…");
  assert.equal(running.root.props["aria-busy"], true);

  const turnedOn = parts(row({ args: " on", outcome: { kind: "success" } }));
  assert.equal(turnedOn.summary, "本会话已开启");
  assert.equal(turnedOn.root.props["aria-busy"], undefined);
  // The note never changes colour with the state.
  assert.equal(turnedOn.root.children[0].props.style.color, "inherit");

  const turnedOff = parts(row({ args: " off", outcome: { kind: "success" } }));
  assert.equal(turnedOff.summary, "本会话已关闭");
  assert.equal(turnedOff.root.children[0].props.style.color, "inherit");

  // A bare toggle and a window that cut the run keep a neutral summary.
  assert.equal(parts(row({ args: null, outcome: { kind: "success" } })).summary, "已切换");
  assert.equal(parts(row({ args: "", outcome: { kind: "success" } })).summary, "已切换");

  const failed = parts(row({ args: " on", outcome: { kind: "error", text: "Usage: /cyrene on|off" } }));
  assert.equal(failed.summary, "切换失败");
  assert.equal(failed.summaryStyle.color, "var(--dsw-alias-state-error-primary)");
  assert.equal(failed.root.children[3].props.title, "Usage: /cyrene on|off");
  assert.equal(failed.glyph, "♪");
});
