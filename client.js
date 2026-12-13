/**
 * Browser half of the Cyrene persona bundle: one pill that turns the persona on
 * or off **in the chat it is drawn in**.
 *
 * The Host folds each Session's choice from its own log and publishes it as the
 * `cyrene-persona` Session projection; the pill renders that value through the
 * slot's `useProjection` seat, so a click in one chat never re-renders — or
 * rewrites — another chat. Writing goes through the `/cyrene` command (the pill
 * always sends an explicit `on`/`off`), the same command a user can type, so the
 * UI and the log have one write path and the choice survives reload, resume,
 * and fork.
 *
 * The same control sits in two seats, because the composer statistics row is
 * drawn only once the conversation has a composer variant: the row under the
 * composer card, and the New Session row above it. Its two neighbours decide
 * which metrics the seat borrows, so the pill reads as one more item in the row
 * that is on screen.
 *
 * The note she signs the pill with is also the glyph of the command itself:
 * `conversation.chat.commandview` is keyed by the command name, so the shipped
 * generic command card is replaced for `cyrene` alone and every other command
 * keeps its default row. The slash menu's icon column is dressed by wrapping the
 * `/` source's candidate pass, because a Host command carries no icon field.
 */
window.__ModuleLoader__.load({
  id: "@local/cyrene-persona",
  factory(require) {
    const React = require("react");
    const h = React.createElement;

    /** Plugin entry id and Client locale namespace share this name. */
    const NS = "cyrene-persona";

    /**
     * SessionProjection key carrying this chat's folded persona state; it equals
     * the plugin id, and `state.js` declares the same key.
     */
    const PROJECTION = NS;

    /** The Host command that records the choice; the pill submits the same line. */
    const COMMAND = "cyrene";

    const zh = {
      "name": "昔涟",
      "hero.label": "往昔的涟漪",
      "pill.aria.on":
        "往昔的涟漪人格已在本会话开启，点击关闭（不影响其他会话）",
      "pill.aria.off":
        "往昔的涟漪人格已在本会话关闭，点击开启（不影响其他会话）",
      "pill.aria.busy": "往昔的涟漪人格切换中",
      "command.running": "切换中…",
      "command.on": "本会话已开启",
      "command.off": "本会话已关闭",
      "command.toggled": "已切换",
      "command.failed": "切换失败",
      "menu.description": "本会话开/关，直接输入即切换",
    };
    const en = {
      "name": "Cyrene",
      "hero.label": "Ripples of Past Reverie",
      "pill.aria.on":
        "The Ripples of Past Reverie persona is on in this chat. Click to turn it off (other chats are unaffected).",
      "pill.aria.off":
        "The Ripples of Past Reverie persona is off in this chat. Click to turn it on (other chats are unaffected).",
      "pill.aria.busy": "Switching the Ripples of Past Reverie persona.",
      "command.running": "Switching…",
      "command.on": "on in this chat",
      "command.off": "off in this chat",
      "command.toggled": "switched",
      "command.failed": "switch failed",
      "menu.description": "On or off in this chat; bare command toggles",
    };

    /**
     * Her pink for the awake state. The theme exposes no pink token, so this is
     * an intentional accent; the value stays legible on both light and dark.
     */
    const PINK = "#ffc6f4";

    /**
     * Seat metrics, copied from the row each seat lives in:
     * - `dock` — the composer statistics pills (`StatsPills.module.css`).
     * - `hero` — the New Session chips, workspace and Agent preset
     *   (`Seat` / `WorkspaceChip`: 28px tall, 13px/500, 0 8px).
     */
    const SEATS = {
      dock: {
        /** A dense row of statistics: her short name, led by her note. */
        labelKey: "name",
        text: {
          fontSize: "calc(var(--dsh-content-font-size-secondary, 13px) - 1px)",
          lineHeight:
            "calc(20px + var(--dsh-content-font-delta-secondary, 0px))",
        },
        button: {
          minHeight: 0,
          padding: "1px 8px",
          gap: "6px",
          fontWeight: "inherit",
        },
        note: 13,
      },
      hero: {
        /** The New Session row is a row of plain labels: no glyph, her full name. */
        labelKey: "hero.label",
        text: { fontSize: "13px", lineHeight: "20px" },
        button: {
          minHeight: 28,
          padding: "0 8px",
          gap: "4px",
          fontWeight: 500,
        },
        note: null,
      },
    };

    function anchorStyle(seat) {
      return { display: "inline-flex", minWidth: 0, ...seat.text };
    }

    /** Same skin as the row's neighbours; the awake state wears her pink. */
    function pillStyle(seat, on, hovered, busy) {
      const interactive = hovered && !busy;
      return {
        display: "inline-flex",
        alignItems: "center",
        boxSizing: "border-box",
        maxWidth: "100%",
        border: "none",
        borderRadius: "var(--dsw-radius-sm)",
        background: interactive
          ? "var(--dsw-alias-interactive-bg-hover)"
          : "transparent",
        color: on
          ? PINK
          : interactive
            ? "var(--dsw-alias-label-secondary)"
            : "var(--dsw-alias-label-tertiary)",
        font: "inherit",
        ...seat.button,
        fontVariantNumeric: "tabular-nums",
        lineHeight: "inherit",
        whiteSpace: "nowrap",
        cursor: busy ? "default" : "pointer",
        opacity: busy ? 0.6 : 1,
      };
    }

    /**
     * The settled command's own Chat row.
     *
     * Command rows key by command name and the shipped fallback draws a generic
     * API glyph for every one of them; this replaces that row for `cyrene`
     * alone, copying the shared disclosure row's metrics: a 16px leading box
     * holding a 14px glyph, a 13px/24px title, a 2px separator dot, and the
     * secondary summary.
     */
    /** One 24px row, shifted by the Settings font-size delta. */
    const ROW_HEIGHT = "calc(24px + var(--dsh-content-font-delta, 0px))";
    const ROW = {
      display: "flex",
      alignItems: "center",
      minWidth: 0,
      height: ROW_HEIGHT,
      color: "var(--dsw-alias-label-tertiary)",
    };
    const ROW_GLYPH = {
      flex: "none",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      width: "calc(16px + var(--dsh-content-font-delta, 0px))",
      height: "calc(16px + var(--dsh-content-font-delta, 0px))",
      marginRight: 6,
      color: "inherit",
    };
    const ROW_TITLE = {
      flex: "none",
      fontSize: "var(--dsh-content-font-size-secondary, 13px)",
      fontWeight: 400,
      lineHeight: ROW_HEIGHT,
      color: "inherit",
    };
    const ROW_DOT = {
      flex: "none",
      width: 2,
      height: 2,
      margin: "0 8px",
      borderRadius: 1,
      background: "var(--dsw-alias-label-caption)",
    };
    const ROW_SUMMARY = {
      flex: "1 1 auto",
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: "var(--dsh-content-font-size-secondary, 13px)",
      lineHeight: ROW_HEIGHT,
    };

    /** The row's secondary text: the word the run recorded, else a neutral summary. */
    function summaryOf(node, t) {
      const word = (node.args ?? "").trim().toLowerCase();
      if (node.outcome === null) return t("command.running");
      if (node.outcome.kind === "error") return t("command.failed");
      if (word === "on") return t("command.on");
      if (word === "off") return t("command.off");
      return t("command.toggled");
    }

    function CyreneCommandRow({ node, t }) {
      const running = node.outcome === null;
      const failed = node.outcome?.kind === "error";
      return h(
        "div",
        {
          "data-cyrene-command": true,
          "data-state": running ? "running" : failed ? "error" : "ok",
          "aria-busy": running || undefined,
          style: ROW,
        },
        h(
          "span",
          { "aria-hidden": true, style: ROW_GLYPH },
          h(
            "span",
            {
              style: {
                fontSize: "calc(14px + var(--dsh-content-font-delta, 0px))",
                lineHeight: 1,
              },
            },
            "♪",
          ),
        ),
        h("span", { style: ROW_TITLE }, t("name")),
        h("span", { "aria-hidden": true, style: ROW_DOT }),
        h(
          "span",
          {
            title: failed ? node.outcome.text : undefined,
            style: {
              ...ROW_SUMMARY,
              color: failed
                ? "var(--dsw-alias-state-error-primary)"
                : "inherit",
            },
          },
          summaryOf(node, t),
        ),
      );
    }

    /**
     * The pass a wrapper this plugin installed was built on. `Symbol.for`
     * survives a module reload: the `/` source belongs to another plugin and
     * keeps our previous wrapper, so a hot swap re-wraps this base instead of
     * stacking another layer or keeping a stale face.
     */
    const BASE = Symbol.for("cyrene-persona/row-base");

    /**
     * Her note wherever she signs: the pill, the Chat row, and the slash menu's
     * 14px icon column. The surrounding row supplies the ink.
     */
    function NoteGlyph({ size = 14 }) {
      return h(
        "span",
        {
          "aria-hidden": true,
          style: {
            flex: "none",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: `${size}px`,
            lineHeight: 1,
          },
        },
        "♪",
      );
    }

    return {
      inject: ["slots", "locale", "remote", "remote.commands", "inputTriggers"],
      apply(ctx) {
        /** This plugin's own dictionary, for copy resolved outside a slot seat. */
        const translate = ctx.locale.bind(NS);

        /**
         * Submit the command that records this chat's choice.
         * @returns a failure line for the console, or null when the Host settled it.
         */
        async function switchPersona(sessionId, wanted) {
          const result = await ctx.remote.commands.execute(
            sessionId,
            `/${COMMAND} ${wanted ? "on" : "off"}`,
            [],
          );
          if (!result.ok)
            return `${result.error.message} (${result.error.code})`;
          if (result.value === undefined)
            return `unknown command: /${COMMAND}`;
          return null;
        }

        function createPill(seat) {
          return function PersonaPill({ t, sessionId, useProjection }) {
            /** Host-folded state of THIS chat; undefined until the projection lands. */
            const enabled = useProjection(PROJECTION);
            const [hovered, setHovered] = React.useState(false);
            const [busy, setBusy] = React.useState(false);

            if (typeof enabled !== "boolean") return null;

            const hint = busy
              ? t("pill.aria.busy")
              : enabled
                ? t("pill.aria.on")
                : t("pill.aria.off");

            const toggle = () => {
              if (busy) return;
              setBusy(true);
              switchPersona(sessionId, !enabled)
                .then((failure) => {
                  if (failure !== null)
                    console.warn(
                      "[cyrene-persona] cannot switch the persona:",
                      failure,
                    );
                })
                .catch((error) => {
                  console.warn(
                    "[cyrene-persona] cannot switch the persona:",
                    error,
                  );
                })
                .finally(() => {
                  setBusy(false);
                });
            };

            return h(
              "span",
              { style: anchorStyle(seat) },
              h(
                "button",
                {
                  type: "button",
                  "aria-pressed": enabled,
                  "aria-label": hint,
                  title: hint,
                  disabled: busy,
                  onClick: toggle,
                  onMouseEnter: () => setHovered(true),
                  onMouseLeave: () => setHovered(false),
                  onFocus: () => setHovered(true),
                  onBlur: () => setHovered(false),
                  style: pillStyle(seat, enabled, hovered, busy),
                },
                seat.note === null ? null : h(NoteGlyph, { size: seat.note }),
                h("span", { "aria-hidden": true }, t(seat.labelKey)),
              ),
            );
          };
        }

        const DockPill = createPill(SEATS.dock);
        const HeroPill = createPill(SEATS.hero);

        ctx.effect(() => {
          const disposeZh = ctx.locale.register(NS, "zh", zh);
          const disposeEn = ctx.locale.register(NS, "en", en);
          return () => {
            disposeZh();
            disposeEn();
          };
        }, "cyrene-persona: dictionaries");

        /**
         * Give this command the slash menu's full first-party face: the note in
         * its icon column, a localized title, and a localized description.
         *
         * A Host command carries no icon or label: the menu draws first-party
         * rows from its own table and leaves every other command a bare row
         * with the catalog description, and a client `CommandContribution`
         * named `cyrene` is a hard collision with the Host command. So this
         * wraps the `/` source's candidate pass and dresses the one row it
         * owns. Every step is feature-detected — an unreadable roster or a
         * reshaped source leaves the plain row in place instead of breaking the
         * menu.
         * @returns whether the command source was found and wrapped.
         */
        function dressCommandSource() {
          const sources = ctx.inputTriggers?.live?.sources;
          if (!Array.isArray(sources)) return false;
          const source = sources.find(
            (entry) => entry?.trigger === "/" && entry?.name === "command",
          );
          if (source === undefined || typeof source.candidates !== "function")
            return false;
          // A reload finds the wrapper this plugin installed earlier; go back
          // to the pass underneath it so the row takes the new face instead of
          // keeping a stale one. An older wrapper without a recorded base is
          // itself wrapped once, which is harmless.
          const candidates = source.candidates[BASE] ?? source.candidates;
          const dressed = async (session, request) => {
            const rows = await candidates.call(source, session, request);
            if (!Array.isArray(rows)) return rows;
            return rows.map((row) => {
              if (row?.name !== COMMAND) return row;
              return {
                ...row,
                ...(row.icon === undefined ? { icon: NoteGlyph } : {}),
                label: translate("name"),
                description: translate("menu.description"),
              };
            });
          };
          dressed[BASE] = candidates;
          source.candidates = dressed;
          return true;
        }

        /**
         * The command source may register after this plugin, so keep trying for
         * a few seconds; the timer stops on the first success and is cleared
         * with the plugin.
         */
        if (!dressCommandSource()) {
          let attempts = 0;
          const timer = setInterval(() => {
            if (dressCommandSource() || ++attempts >= 40) clearInterval(timer);
          }, 250);
          ctx.effect(() => () => clearInterval(timer), "cyrene-persona: menu row");
        }

        /** Register one cell in one slot, in this plugin's locale. */
        function seat(name, cell, component) {
          ctx.slots.inject(name, () =>
            ctx.slots.register({ name, locale: NS, ...cell }, component),
          );
        }

        // Under the composer card, beside the statistics readings.
        seat("conversation.composer.dock", { id: NS, order: 2 }, DockPill);
        // In the New Session row, before the first message is sent.
        seat("conversation.hero.options", { id: NS, order: 0 }, HeroPill);
        // The Chat row for this command alone: the slot keys by command name.
        seat("conversation.chat.commandview", { key: COMMAND }, CyreneCommandRow);
      },
    };
  },
});
