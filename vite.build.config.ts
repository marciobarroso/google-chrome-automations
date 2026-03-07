import { defineConfig } from 'vite';
import path from 'path';

// Determine which entry to build based on BUILD_ENTRY env var.
// This config is invoked 3 times (once per entry point) to produce
// self-contained scripts with no shared chunks — required for Chrome extensions.
const entry = process.env.BUILD_ENTRY || 'popup';

const entries: Record<string, { input: string; outDir: string; fileName: string }> = {
  popup: {
    input: path.resolve(__dirname, 'src/popup/popup.ts'),
    outDir: 'dist/popup',
    fileName: 'popup.js',
  },
  background: {
    input: path.resolve(__dirname, 'src/background/serviceWorker.ts'),
    outDir: 'dist/background',
    fileName: 'serviceWorker.js',
  },
  content: {
    input: path.resolve(__dirname, 'src/content/index.ts'),
    outDir: 'dist/content',
    fileName: 'index.js',
  },
  editor: {
    input: path.resolve(__dirname, 'src/editor/editor.ts'),
    outDir: 'dist/editor',
    fileName: 'editor.js',
  },
};

const current = entries[entry];
if (!current) {
  throw new Error(`Unknown BUILD_ENTRY: ${entry}. Use popup, background, content, or editor.`);
}

export default defineConfig({
  build: {
    outDir: current.outDir,
    emptyOutDir: false,
    target: 'es2020',
    sourcemap: false,
    minify: false,
    lib: {
      entry: current.input,
      formats: ['es'],
      fileName: () => current.fileName,
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
