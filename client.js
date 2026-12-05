/**
 * Browser half of the Cyrene persona bundle: one pill that turns the persona on
 * or off.
 *
 * The button writes the Host plugin's volatile `enabled` Config field through
 * the shared configuration-form service (`ctx.configForms`), the same path the
 * Settings page uses. The Host section reads that field on every prompt
 * assembly, so a click changes the next model step — no restart, no session
 * command, and no extra chat rows.
 *
 * The same control sits in two seats, because the composer statistics row is
 * drawn only once the conversation has a composer variant: the row under the
 * composer card, and the New Session row above it. Its two neighbours decide
 * which metrics the seat borrows, so the pill reads as one more item in the row
 * that is on screen.
 */
window.__ModuleLoader__.load({
  id: "@local/cyrene-persona",
  factory(require) {
    const React = require("react");
    const h = React.createElement;

    /** Plugin entry id and Client locale namespace share this name. */
    const NS = "cyrene-persona";

    const zh = {
      "dock.label": "昔涟",
      "hero.label": "往昔的涟漪",
      "pill.aria.on": "往昔的涟漪人格已开启，点击关闭",
      "pill.aria.off": "往昔的涟漪人格已关闭，点击开启",
      "pill.aria.busy": "往昔的涟漪人格切换中",
      "pill.aria.readonly": "往昔的涟漪人格当前不可编辑",
    };
    const en = {
      "dock.label": "Cyrene",
      "hero.label": "Ripples of Past Reverie",
      "pill.aria.on":
        "The Ripples of Past Reverie persona is on. Click to turn it off.",
      "pill.aria.off":
        "The Ripples of Past Reverie persona is off. Click to turn it on.",
      "pill.aria.busy": "Switching the Ripples of Past Reverie persona.",
      "pill.aria.readonly":
        "The Ripples of Past Reverie persona cannot be edited right now.",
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
        labelKey: "dock.label",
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
    function pillStyle(seat, on, hovered, busy, writable) {
      const interactive = hovered && writable && !busy;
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
        cursor: writable && !busy ? "pointer" : "default",
        opacity: busy ? 0.6 : 1,
      };
    }

    return {
      inject: ["slots", "locale", "configForms"],
      apply(ctx) {
        const form = ctx.configForms.get(NS);
        const subscribe = form.subscribe.bind(form);
        const getSnapshot = form.getSnapshot.bind(form);

        /** One eighth note, her signature, sitting just before her name. */
        function note(seat) {
          if (seat.note === null) return null;
          return h(
            "span",
            {
              "aria-hidden": true,
              style: {
                flex: "none",
                fontSize: `${seat.note}px`,
                lineHeight: 1,
              },
            },
            "♪",
          );
        }

        function createPill(seat) {
          return function PersonaPill({ t }) {
            const snapshot = React.useSyncExternalStore(subscribe, getSnapshot);
            const [hovered, setHovered] = React.useState(false);
            const [busy, setBusy] = React.useState(false);

            if (snapshot.status !== "ready" || snapshot.value === undefined)
              return null;

            const on = snapshot.value.enabled === true;
            const writable = snapshot.writable === true;
            const hint = !writable
              ? t("pill.aria.readonly")
              : busy
                ? t("pill.aria.busy")
                : on
                  ? t("pill.aria.on")
                  : t("pill.aria.off");

            const toggle = () => {
              if (busy || !writable) return;
              setBusy(true);
              form
                .set("enabled", !on)
                .catch((error) => {
                  console.warn(
                    "[cyrene-persona] cannot save the persona toggle:",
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
                  "aria-pressed": on,
                  "aria-label": hint,
                  title: hint,
                  disabled: busy || !writable,
                  onClick: toggle,
                  onMouseEnter: () => {
                    setHovered(true);
                  },
                  onMouseLeave: () => {
                    setHovered(false);
                  },
                  onFocus: () => {
                    setHovered(true);
                  },
                  onBlur: () => {
                    setHovered(false);
                  },
                  style: pillStyle(seat, on, hovered, busy, writable),
                },
                note(seat),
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

        /** Under the composer card, beside the statistics readings. */
        ctx.slots.inject("conversation.composer.dock", () =>
          ctx.slots.register(
            {
              name: "conversation.composer.dock",
              id: "cyrene-persona",
              order: 2,
              locale: NS,
            },
            DockPill,
          ),
        );

        /** In the New Session row, before the first message is sent. */
        ctx.slots.inject("conversation.hero.options", () =>
          ctx.slots.register(
            {
              name: "conversation.hero.options",
              id: "cyrene-persona",
              order: 0,
              locale: NS,
            },
            HeroPill,
          ),
        );
      },
    };
  },
});
