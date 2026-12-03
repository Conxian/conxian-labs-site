/** @type {import('tailwindcss').Config} */
/*
 * Homepage-only Tailwind projection of the Ivory Foundation palette.
 *
 * css/site.css owns the palette literals (`--cx-*` under `:root`). This file
 * maps the utility names the homepage markup uses onto those tokens with
 * `var()`, so there is exactly one place a colour is defined. A palette change
 * in site.css flows through to the compiled utilities with no rebuild of the
 * palette itself — only `npm run build:css` when a *class* is added or removed.
 *
 * Only the names the markup actually uses are kept. Four earlier entries
 * (`surface-container-low`, `surface-container-high`, `outline`,
 * `outline-variant`) had no canonical token and no usage, so they were
 * removed rather than left as a second, drifting palette.
 *
 * Opacity modifiers (`bg-primary/50`) do not work on var() colours; none are
 * used, and adding one requires a real colour value instead.
 */
module.exports = {
  content: ["./index.html"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        "background": "var(--cx-bg)",
        "on-background": "var(--cx-ink)",
        "primary": "var(--cx-accent)",
        "primary-container": "var(--cx-accent-dim)",
        "accent-emerald": "var(--cx-primary)",
        "surface": "var(--cx-surface)",
        "surface-container": "var(--cx-surface-low)",
        "on-surface": "var(--cx-ink)",
        "on-surface-variant": "var(--cx-dim)"
      },
      borderRadius: {
        "DEFAULT": "var(--cx-radius)",
        "lg": "8px",
        "xl": "16px",
        "full": "9999px"
      },
      fontFamily: {
        "mono": ["JetBrains Mono", "monospace"],
        "headline": ["JetBrains Mono", "monospace"],
        "body": ["JetBrains Mono", "monospace"],
        "label": ["JetBrains Mono", "monospace"]
      }
    }
  }
}
