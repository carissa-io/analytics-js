// dist/index.js (ES module) + dist/carissa.min.js (the gtag-style <script>, an IIFE) + dist/index.d.ts
import { build } from 'esbuild'
import { copyFileSync, mkdirSync } from 'node:fs'

mkdirSync('dist', { recursive: true })
await build({ entryPoints: ['src/index.js'], outfile: 'dist/index.js', bundle: true, format: 'esm', target: 'es2019', minify: false })
await build({ entryPoints: ['src/snippet.js'], outfile: 'dist/carissa.min.js', bundle: true, format: 'iife', target: 'es2017', minify: true })
copyFileSync('src/index.d.ts', 'dist/index.d.ts')
console.log('built dist/')
