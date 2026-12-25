import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const SEARCH = 'A tower defence game. You plant defenders beside a winding path, upgrade them and your beehive with honey, and hold off ants, beetles, wasps and snails through levels that get harder until the hive falls. Royal jelly buys permanent upgrades for the next run. Bright hand-drawn meadow, made for a phone held upright.';

// `build` makes the app that goes inside the iOS project.
// `build:preview` makes one self-contained page for sharing a playable link.
export default defineConfig(({ mode }) =>
  mode === 'preview'
    ? {
        plugins: [viteSingleFile(), { name: 'search-text', transformIndexHtml: (h: string) => h.replace('</title>', `</title>\n<meta name="claude:search" content="${SEARCH}">`) }],
        build: { outDir: 'dist-preview', target: 'es2022', assetsInlineLimit: 1e8 },
      }
    : { base: './', build: { outDir: 'dist', target: 'es2022' } },
);
