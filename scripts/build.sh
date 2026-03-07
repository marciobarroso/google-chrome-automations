#!/usr/bin/env bash
set -e

# Clean dist
rm -rf dist

# Build each entry point as a self-contained script
BUILD_ENTRY=popup   npx vite build --config vite.build.config.ts
BUILD_ENTRY=background npx vite build --config vite.build.config.ts
BUILD_ENTRY=content npx vite build --config vite.build.config.ts
BUILD_ENTRY=editor  npx vite build --config vite.build.config.ts

# Copy static files
cp manifest.json dist/manifest.json
cp src/popup/popup.html dist/popup/popup.html
cp src/popup/popup.css dist/popup/popup.css
mkdir -p dist/editor
cp src/editor/editor.html dist/editor/editor.html
cp src/editor/editor.css dist/editor/editor.css

# Copy icons
mkdir -p dist/icons
cp icons/*.png dist/icons/

echo ""
echo "✅ Extension built successfully to dist/"
