import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { corpusModule, symmetricMatrixModule } from './scripts/packQuranData';

// Vite bundles each worker separately. Give every build the same external
// module URL, independent of Rollup's per-entry export names.
function sharedCorpora(): Plugin {
  const emitted = new Map<string, string>();
  return {
    name: 'shared-quran-corpora',
    apply: 'build',
    enforce: 'pre',
    buildStart() { emitted.clear(); },
    transformIndexHtml() {
      return Array.from(emitted.values(), file => ({
        tag: 'link',
        attrs: { rel: 'modulepreload', href: './assets/' + file, crossorigin: '' },
      }));
    },
    async resolveId(source, importer) {
      // The comparison lab fallback is identical to the main dataset today.
      // Keep it independent if either file ever changes.
      if (source.endsWith('/surahs.json')) {
        const fallback = await this.resolve(source, importer, { skipSelf: true });
        if (!fallback?.id.endsWith('/src/data/surahs.json')) return;
        const main = fallback.id.replace(/surahs\.json$/, 'surahs_fatihah.json');
        this.addWatchFile(fallback.id);
        this.addWatchFile(main);
        if (readFileSync(fallback.id).equals(readFileSync(main))) return main;
        return fallback;
      }
      if (!/\/quranCorpus(?:_madani)?\.json$/.test(source)) return;
      const resolved = await this.resolve(source, importer, { skipSelf: true });
      if (!resolved) return;
      const id = resolved.id;
      let file = emitted.get(id);
      if (!file) {
        this.addWatchFile(id);
        const code = corpusModule(readFileSync(id, 'utf8'));
        const hash = createHash('sha256').update(code).digest('hex').slice(0, 16);
        file = path.basename(id, '.json') + '-' + hash + '.js';
        this.emitFile({ type: 'asset', fileName: 'assets/' + file, source: code });
        emitted.set(id, file);
      }
      return { id: './' + file, external: true };
    },
  };
}

function compactStatistics(): Plugin {
  return {
    name: 'compact-quran-statistics',
    apply: 'build',
    enforce: 'post',
    transform(_code, id) {
      if (!/\/similarityMatrix_(fatihah|madani)\.json$/.test(id)) return;
      const code = symmetricMatrixModule(readFileSync(id, 'utf8'));
      if (code) return { code, map: null };
    },
  };
}

export default defineConfig(() => {
  return {
    worker: { format: 'es' as const, plugins: () => [sharedCorpora()] },
    plugins: [react(), tailwindcss(), sharedCorpora(), compactStatistics()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true as const,
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
