# My portfolio

This repository holds the source for my personal portfolio, a terminal-inspired interface for browsing my projects. You can walk the project tree, read project READMEs, search for files, or follow repository links to GitHub.

The portfolio is a static site built with Astro and a small vanilla TypeScript client. Project READMEs are fetched and rendered at build time, so every page arrives as plain HTML and each README has its own URL. You can navigate with a mouse, touch, or Vim-style keys. Press ? or enter :help in the app to open the help; :help {topic} jumps to a topic, for example :help clipboard. Help files live in src/help/ and each topic has its own URL under /help/.
