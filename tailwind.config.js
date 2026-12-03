/** @type {import('tailwindcss').Config} */
/*
 * Homepage-only Tailwind projection of the Ivory Foundation palette.
 * css/site.css holds the canonical literals (`--cx-*`); this file exists only
 * because the homepage utilities are compiled ahead of time. Where a value
 * below differs from its --cx-* counterpart it is a legacy near-miss kept to
 * avoid an unverified visual change on the homepage — align both together, and
 * rebuild with `npm run build:css`, if the two are ever reconciled.
 */
module.exports = {
  content: ["./index.html"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        "background": "#FDFBF7",
        "on-background": "#121212",
        "primary": "#C25E00",
        "primary-container": "#944600",
        "accent-emerald": "#2E403B",
        "surface": "#FDFBF7",
        "surface-container": "#F5F2ED",
        "surface-container-low": "#F9F7F2",
        "surface-container-high": "#F0EDE8",
        "on-surface": "#121212",
        "on-surface-variant": "#555555",
        "outline": "#897265",
        "outline-variant": "#E8E4DE"
      },
      borderRadius: {
        "DEFAULT": "4px",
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
