import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Vercel Build Output API: CDN serves assets, a Node function renders SSR pages.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, '.vercel', 'output');
const dist = join(root, 'dist', 'frontend');
const apiOrigin = new URL(process.env.API_ORIGIN || 'https://fashionshop-angular-dotnet.onrender.com');
if (apiOrigin.protocol !== 'https:' || apiOrigin.username || apiOrigin.password) {
  throw new Error('API_ORIGIN must be a public HTTPS backend origin');
}

// Clean only this project's generated Vercel output, never source files.
if (dirname(output) !== join(root, '.vercel')) throw new Error('Unexpected output path');
rmSync(output, { recursive: true, force: true });
const fn = join(output, 'functions', '__ssr.func');
mkdirSync(fn, { recursive: true });
cpSync(join(dist, 'browser'), join(output, 'static'), { recursive: true });
cpSync(join(dist, 'server'), join(fn, 'server'), { recursive: true });

// Allow the exact Vercel hosts before the Angular server module is loaded.
writeFileSync(join(fn, 'index.mjs'), `
const hosts = [process.env.NG_ALLOWED_HOSTS, process.env.VERCEL_URL,
  process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
  .filter(Boolean).join(',');
if (hosts) process.env.NG_ALLOWED_HOSTS = hosts;
process.env.API_ORIGIN ||= ${JSON.stringify(apiOrigin.origin)};
const { reqHandler } = await import('./server/server.mjs');
export default reqHandler;
`);

writeFileSync(join(fn, '.vc-config.json'), JSON.stringify({
  runtime: 'nodejs24.x', handler: 'index.mjs', launcherType: 'Nodejs',
  maxDuration: 120, supportsResponseStreaming: true,
}, null, 2));

// Preserve same-origin API calls and HttpOnly refresh cookies; keep SSR as fallback.
writeFileSync(join(output, 'config.json'), JSON.stringify({
  version: 3,
  routes: [
    { src: '^(/api/v1(?:/.*)?)$', dest: `${apiOrigin.origin}$1` },
    { handle: 'filesystem' },
    { src: '^/.*$', dest: '/__ssr' },
  ],
}, null, 2));
