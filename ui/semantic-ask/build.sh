#!/bin/sh
# Rebuild canvas.js and canvas.css in a scratch copy. Usage: build.sh SCRATCH_DIR  (SCRATCH_DIR must hold a node_modules with
# react 18.3.1, react-dom, @xyflow/react 12.3.6, @dagrejs/dagre 1.1.4 and esbuild 0.24.2, e.g. from `npm ci` with package.json).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
S=${1:?scratch dir}
rm -rf "$S/src" && cp -R "$HERE/src" "$S/src" && cp "$HERE/src/package.json" "$S/package.json" 2>/dev/null || cp "$HERE/package.json" "$S/package.json"
cd "$S" && ./node_modules/.bin/esbuild src/main.jsx --bundle --minify --format=iife --target=es2020 --jsx=automatic \
  --define:process.env.NODE_ENV='"production"' --outfile="$HERE/canvas.js" --legal-comments=none
