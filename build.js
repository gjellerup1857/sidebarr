import { build } from 'vite';
import preact from '@preact/preset-vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, 'dist');
const isWatch = process.argv.includes('--watch');

const staticFiles = [
  'manifest.json',
  'rules.json',
  'adblock-rules.json',
  'clipboard-patch.js',
  'deepseek-oauth-fix.js',
  'iframe-layout-fix.js',
  'iframe-layout-fix.css',
  'sidepanel-overflow-fix.js',
  'sidepanel-overflow-fix.css',
  'unified-sidepanel-fix.js',
  'unified-sidepanel-fix.css',
  'youtube-adblock.js',
  'youtube-adblock.css',
  'youtube-cleaner-main.js',
  'youtube-sidepanel-fix.js',
  'youtube-sidepanel-fix.css'
];

function copyStaticAssets() {
  for (const file of staticFiles) {
    const src = path.resolve(__dirname, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.resolve(distDir, file));
    }
  }

  const iconsDir = path.resolve(__dirname, 'icons');
  if (fs.existsSync(iconsDir)) {
    fs.cpSync(iconsDir, path.resolve(distDir, 'icons'), { recursive: true });
  }
}

async function runBuild() {
  console.log('🚀 Starting Sidebarr Extension build...');
  const startTime = Date.now();

  if (!isWatch && fs.existsSync(distDir)) {
    fs.rmSync(distDir, { recursive: true, force: true });
  }
  fs.mkdirSync(distDir, { recursive: true });

  // 1. Build Sidepanel HTML + UI
  console.log('📦 [1/3] Building Sidepanel UI (Preact + CSS Modules)...');
  await build({
    configFile: false,
    plugins: [preact()],
    root: path.resolve(__dirname, 'src/sidepanel'),
    base: './',
    build: {
      outDir: distDir,
      emptyOutDir: false,
      watch: isWatch ? {} : null,
      rollupOptions: {
        input: path.resolve(__dirname, 'src/sidepanel/sidepanel.html'),
        output: {
          entryFileNames: 'assets/[name].js',
          chunkFileNames: 'assets/[name].js',
          assetFileNames: (asset) => {
            if (asset.name && asset.name.endsWith('.css')) return 'assets/[name].[ext]';
            return 'assets/[name].[ext]';
          }
        }
      }
    }
  });

  // 2. Build Content Script (IIFE, standalone bundle)
  console.log('📦 [2/3] Building Content Script (Shadow DOM + CSS Modules)...');
  await build({
    configFile: false,
    plugins: [preact()],
    build: {
      outDir: distDir,
      emptyOutDir: false,
      watch: isWatch ? {} : null,
      lib: {
        entry: path.resolve(__dirname, 'src/content/index.jsx'),
        name: 'SidebarrContent',
        formats: ['iife'],
        fileName: () => 'content.js'
      },
      rollupOptions: {
        output: {
          extend: true,
          assetFileNames: (asset) => {
            if (asset.name && asset.name.endsWith('.css')) return 'content.css';
            return 'assets/[name].[ext]';
          }
        }
      }
    },
    define: {
      'process.env.NODE_ENV': JSON.stringify('production')
    }
  });

  // 2.1 內聯 CSS 注入 dist/content.js，實現 0ms 同步無閃爍渲染與零 CSP 網路請求警告
  const contentCssPath = path.resolve(distDir, 'content.css');
  const contentJsPath = path.resolve(distDir, 'content.js');
  if (fs.existsSync(contentCssPath) && fs.existsSync(contentJsPath)) {
    const cssContent = fs.readFileSync(contentCssPath, 'utf8');
    let jsContent = fs.readFileSync(contentJsPath, 'utf8');
    const escapedCss = JSON.stringify(cssContent).slice(1, -1);
    jsContent = jsContent.replaceAll('__SBX_INLINE_CSS__', escapedCss);
    fs.writeFileSync(contentJsPath, jsContent, 'utf8');
  }

  // 3. Build Background Service Worker (ESM)
  console.log('📦 [3/3] Building Background Service Worker...');
  await build({
    configFile: false,
    build: {
      outDir: distDir,
      emptyOutDir: false,
      watch: isWatch ? {} : null,
      lib: {
        entry: path.resolve(__dirname, 'src/background/index.js'),
        formats: ['es'],
        fileName: () => 'background.js'
      },
      rollupOptions: {
        output: {
          codeSplitting: false
        }
      }
    },
    define: {
      'process.env.NODE_ENV': JSON.stringify('production')
    }
  });

  // 4. Copy static assets
  console.log('📂 Copying manifests, rules, icons and patch scripts...');
  copyStaticAssets();

  console.log(`✨ Build completed successfully in ${Date.now() - startTime}ms! Output: dist/`);
}

runBuild().catch((err) => {
  console.error('❌ Build failed:', err);
  process.exit(1);
});
