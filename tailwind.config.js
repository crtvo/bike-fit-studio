// Used only to regenerate the CSS inlined in index.html (see CLAUDE.md). The site itself has no build step.
module.exports = {
  "content": [
    "./index.html"
  ],
  "darkMode": "class",
  "theme": {
    "extend": {
      "fontFamily": {
        "sans": [
          "Inter",
          "system-ui",
          "sans-serif"
        ],
        "mono": [
          "JetBrains Mono",
          "monospace"
        ]
      },
      "colors": {
        "cad": {
          "bg": "#070b12",
          "panel": "#0d1320",
          "card": "#131c2e",
          "border": "#212e45",
          "cyan": "#38bdf8",
          "amber": "#fbbf24",
          "emerald": "#34d399",
          "rose": "#fb7185"
        }
      }
    }
  }
};
