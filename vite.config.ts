import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';
import { defineConfig } from 'vite-plus';

const scriptHashPlaceholder = '__ENTRY_SCRIPT_HASH__';
const styleHashPlaceholder = '__ENTRY_STYLE_HASH__';

function contentSecurityPolicyHash(source: string): string {
  return `'sha256-${createHash('sha256').update(source).digest('base64')}'`;
}

function exportSpecifiersToGetters(specifiers: string): string {
  return specifiers
    .split(',')
    .map((spec) => spec.trim())
    .filter(Boolean)
    .map((spec) => {
      const [local, exported] = spec.split(/\s+as\s+/);
      return `get ${exported ?? local}(){return ${local}}`;
    })
    .join(',');
}

function importSpecifiersToBindings(specifiers: string): string {
  return specifiers
    .split(',')
    .map((spec) => spec.trim())
    .filter(Boolean)
    .map((spec) => {
      const [imported, local] = spec.split(/\s+as\s+/);
      return local === undefined ? imported : `${imported}:${local}`;
    })
    .join(',');
}

interface BundleChunkLike {
  code: string;
  exports: string[];
  fileName: string;
  imports: string[];
  type: 'chunk';
}

function bridgeInlinedEntryExports(
  scriptSource: string,
  entryScript: BundleChunkLike,
  bundle: Readonly<Record<string, BundleChunkLike | { type: 'asset' }>>,
): string {
  const dependentChunks = Object.values(bundle).flatMap((entry) =>
    entry.type === 'chunk' && entry !== entryScript && entry.imports.includes(entryScript.fileName)
      ? [entry]
      : [],
  );
  if (dependentChunks.length === 0 && entryScript.exports.length === 0) return scriptSource;
  const exportMatch = scriptSource.match(/export\s*\{([^}]*)\}\s*;?\s*$/);
  if (exportMatch === null) {
    throw new Error('Could not rewrite exports of the inlined entry script.');
  }
  const getters = exportSpecifiersToGetters(exportMatch[1]!);
  const entryBase = basename(entryScript.fileName);
  const escapedBase = entryBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const namedImportRe = new RegExp(
    `import\\s*\\{([^}]*)\\}\\s*from\\s*["'\`]\\.\\/${escapedBase}["'\`]\\s*;?`,
    'g',
  );
  const sideEffectImportRe = new RegExp(`import\\s*["'\`]\\.\\/${escapedBase}["'\`]\\s*;?`, 'g');
  for (const chunk of dependentChunks) {
    chunk.code = chunk.code
      .replace(
        namedImportRe,
        (_match: string, specifiers: string) =>
          `const{${importSpecifiersToBindings(specifiers)}}=globalThis.__affordiEntry;`,
      )
      .replace(sideEffectImportRe, '');
    if (chunk.code.includes(entryBase)) {
      throw new Error(`Unrewritten import of inlined entry in ${chunk.fileName}.`);
    }
    chunk.imports = chunk.imports.filter((file) => file !== entryScript.fileName);
  }
  return `${scriptSource.slice(0, exportMatch.index)}Object.defineProperty(globalThis,"__affordiEntry",{value:{${getters}}});`;
}

function inlineEntryAssets(): Plugin {
  let scriptHash: string | null = null;
  let styleHash: string | null = null;

  return {
    name: 'affordi-inline-entry-assets',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const htmlAsset = bundle['index.html'];
        if (htmlAsset?.type !== 'asset') throw new Error('The build did not emit index.html.');
        let html = String(htmlAsset.source);

        const stylesheet = Object.values(bundle).find(
          (entry) => entry.type === 'asset' && entry.fileName.endsWith('.css'),
        );
        if (stylesheet === undefined || stylesheet.type !== 'asset') {
          throw new Error('The build did not emit an entry stylesheet.');
        }
        const stylesheetSource = String(stylesheet.source).replaceAll('</style', '<\\/style');
        const stylesheetTag = `<link rel="stylesheet" crossorigin href="/${stylesheet.fileName}">`;
        if (!html.includes(stylesheetTag))
          throw new Error('Could not locate the entry stylesheet tag.');
        html = html.replace(stylesheetTag, () => `<style>${stylesheetSource}</style>`);
        styleHash = contentSecurityPolicyHash(stylesheetSource);
        delete bundle[stylesheet.fileName];

        const entryScript = Object.values(bundle).find(
          (entry) => entry.type === 'chunk' && entry.isEntry,
        );
        if (entryScript === undefined || entryScript.type !== 'chunk') {
          throw new Error('The build did not emit an entry script.');
        }
        let scriptSource = entryScript.code;
        for (const importedFile of [...entryScript.imports, ...entryScript.dynamicImports]) {
          scriptSource = scriptSource.replaceAll(`./${basename(importedFile)}`, `/${importedFile}`);
        }
        scriptSource = bridgeInlinedEntryExports(scriptSource, entryScript, bundle);
        scriptSource = scriptSource.replaceAll('</script', '<\\/script');
        const scriptTag = `<script type="module" crossorigin src="/${entryScript.fileName}"></script>`;
        if (!html.includes(scriptTag)) throw new Error('Could not locate the entry script tag.');
        html = html.replace(scriptTag, () => `<script type="module">${scriptSource}</script>`);
        scriptHash = contentSecurityPolicyHash(scriptSource);
        delete bundle[entryScript.fileName];

        htmlAsset.source = html;
      },
    },
    async writeBundle(options) {
      if (scriptHash === null || styleHash === null) {
        throw new Error('Entry asset hashes were not generated.');
      }
      const outputDirectory = resolve(options.dir ?? 'dist');
      const headersPath = resolve(outputDirectory, '_headers');
      const headers = await readFile(headersPath, 'utf8');
      if (!headers.includes(scriptHashPlaceholder) || !headers.includes(styleHashPlaceholder)) {
        throw new Error('Cloudflare CSP hash placeholders are missing.');
      }
      await writeFile(
        headersPath,
        headers.replace(scriptHashPlaceholder, scriptHash).replace(styleHashPlaceholder, styleHash),
      );
    },
  };
}

export default defineConfig({
  // Affordi has a single page, so unknown paths return a real 404 instead of the app shell.
  appType: 'mpa',
  fmt: {
    printWidth: 100,
    singleQuote: true,
    ignorePatterns: ['dist/**', 'coverage/**', 'playwright-report/**', 'test-results/**'],
  },
  lint: {
    plugins: ['react'],
    categories: {
      correctness: 'error',
      perf: 'warn',
      suspicious: 'warn',
    },
    rules: {
      'react/react-in-jsx-scope': 'off',
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
    ignorePatterns: ['dist/**', 'coverage/**', 'playwright-report/**', 'test-results/**'],
  },
  run: {
    cache: {
      scripts: true,
      tasks: true,
    },
    tasks: {
      'precommit:all': {
        command: 'true',
        dependsOn: ['check', 'lint:actions', 'test'],
        cache: false,
      },
      'verify:all': {
        command: ['node scripts/check-bundle.mjs', 'node scripts/check-pwa.mjs'],
        dependsOn: [
          'check',
          'lint:actions',
          'doctor',
          'doctor:design',
          'fallow:check',
          'test:coverage',
          'build',
        ],
        cache: false,
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeManifestIcons: false,
      manifest: {
        id: '/',
        name: 'Affordi',
        short_name: 'Affordi',
        description: 'Turn prices into the time it takes to earn them.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#f5f3ef',
        background_color: '#f5f3ef',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Cost',
            short_name: 'Cost',
            url: '/#cost',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Earnings',
            short_name: 'Earnings',
            url: '/#earnings',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Monthly',
            short_name: 'Monthly',
            url: '/#monthly',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        navigateFallback: '/index.html',
        navigateFallbackAllowlist: [/^\/$/],
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
      },
    }),
    inlineEntryAssets(),
  ],
  test: {
    pool: 'vmThreads',
    projects: [
      {
        extends: true,
        test: {
          name: 'domain',
          environment: 'node',
          setupFiles: ['./src/test/setup.ts'],
          include: ['src/domain/**/*.test.ts'],
          exclude: [
            'src/domain/backup.test.ts',
            'src/domain/bills.test.ts',
            'src/domain/fixedCosts.test.ts',
            'src/domain/i18n.test.ts',
            'src/domain/keyboardFocus.test.ts',
            'src/domain/storage.preferences.test.ts',
            'src/domain/storage.test.ts',
            'src/domain/theme.test.ts',
          ],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          setupFiles: ['./src/test/setup.ts'],
          include: [
            'src/**/*.test.tsx',
            'src/domain/backup.test.ts',
            'src/domain/bills.test.ts',
            'src/domain/fixedCosts.test.ts',
            'src/domain/i18n.test.ts',
            'src/domain/keyboardFocus.test.ts',
            'src/domain/storage.preferences.test.ts',
            'src/domain/storage.test.ts',
            'src/domain/theme.test.ts',
          ],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/test/**'],
      thresholds: {
        branches: 85,
        functions: 95,
        lines: 90,
        statements: 90,
      },
    },
  },
});
