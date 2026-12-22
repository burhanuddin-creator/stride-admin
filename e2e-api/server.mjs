/**
 * Starts a THROWAWAY local Stride Laravel API for the real-browser integration suite (playwright.api.config.ts).
 *
 * Isolation — nothing here touches a real environment:
 *  - SQLite database and the whole Laravel storage folder (sessions, cache, logs, uploaded images) live in a fresh
 *    temporary folder, deleted and recreated on every run (LARAVEL_STORAGE_PATH, DB_DATABASE).
 *  - Mail is off (ADMIN_MAIL_DELIVERY=off, MAIL_MAILER=array, appointment mail off): nothing can be sent.
 *  - A random APP_KEY is generated per run. The backend's real .env is never read for these keys or written: process
 *    environment variables take precedence over .env in Laravel (immutable dotenv).
 *  - Binds to localhost only. APP_ENV=local, so the admin API only answers loopback requests anyway.
 *
 * The backend folder defaults to ../stride-platform/backend (override with STRIDE_BACKEND_DIR).
 */
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const API_PORT = 8010;
export const WEB_PORT = 3101;
/** PHP's built-in server (internal). It handles one connection at a time, so an idle browser connection (pre-connect,
 * keep-alive) can block it; a small proxy on API_PORT takes the browser connections and forwards each request on a
 * fresh connection. Headers (Host, Origin, Cookie) pass through unchanged. */
const PHP_PORT = 8011;

const backend = path.resolve(process.env.STRIDE_BACKEND_DIR ?? path.join(process.cwd(), '..', 'stride-platform', 'backend'));
const root = path.join(tmpdir(), 'stride-admin-api-e2e');
const storage = path.join(root, 'storage');
const php = process.env.PHP_BINARY ?? 'php';

rmSync(root, { recursive: true, force: true });
for (const dir of ['app/blog-media', 'framework/cache/data', 'framework/sessions', 'framework/views', 'logs']) {
  mkdirSync(path.join(storage, dir), { recursive: true });
}
const database = path.join(root, 'database.sqlite');
writeFileSync(database, '');

const env = {
  APP_ENV: 'local',
  APP_DEBUG: 'false',
  APP_KEY: `base64:${randomBytes(32).toString('base64')}`,
  APP_URL: `http://localhost:${API_PORT}`,
  LARAVEL_STORAGE_PATH: storage,
  DB_CONNECTION: 'sqlite',
  DB_DATABASE: database,
  SESSION_DRIVER: 'file',
  SESSION_LIFETIME: '120',
  SESSION_COOKIE: 'stride_admin_e2e_session',
  SESSION_DOMAIN: 'null',
  SESSION_SECURE_COOKIE: 'false',
  SESSION_SAME_SITE: 'lax',
  CACHE_STORE: 'file',
  QUEUE_CONNECTION: 'sync',
  LOG_CHANNEL: 'single',
  MAIL_MAILER: 'array',
  ADMIN_MAIL_DELIVERY: 'off',
  APPOINTMENT_MAIL_DELIVERY: 'off',
  ADMIN_ALLOWED_ORIGINS: `http://localhost:${WEB_PORT}`,
  ADMIN_FRONTEND_URL: `http://localhost:${WEB_PORT}`,
  BLOG_MEDIA_URL: '',
  // Config and route caches for speed, kept in the temporary folder (never the backend's bootstrap/cache). Laravel only
  // treats paths starting with / or \ as absolute, so on Windows these are given relative to the backend folder.
  APP_CONFIG_CACHE: path.relative(backend, path.join(root, 'cache', 'config.php')),
  APP_ROUTES_CACHE: path.relative(backend, path.join(root, 'cache', 'routes.php')),
};
mkdirSync(path.join(root, 'cache'), { recursive: true });
const childEnv = { ...process.env, ...env };

// The tests run artisan commands (invitation links) with exactly this environment.
writeFileSync(path.join(root, 'state.json'), JSON.stringify({ backend, php, env }, null, 2));

const artisan = (...args) =>
  execFileSync(php, ['-d', 'variables_order=EGPCS', 'artisan', ...args], {
    cwd: backend,
    env: childEnv,
    stdio: 'pipe',
  }).toString();
artisan('config:clear');
artisan('migrate', '--force', '--no-interaction');
artisan('config:cache');
artisan('route:cache');

const server = spawn(
  php,
  // Like `php artisan serve`: run from public/ with Laravel's router script (it resolves index.php from the cwd).
  [
    '-d',
    'variables_order=EGPCS',
    // OPcache, if the extension is available (ignored otherwise): PHP's server loads the whole framework per request.
    '-d',
    'zend_extension=opcache',
    '-d',
    'opcache.enable_cli=1',
    '-S',
    `127.0.0.1:${PHP_PORT}`,
    path.join(backend, 'vendor', 'laravel', 'framework', 'src', 'Illuminate', 'Foundation', 'resources', 'server.php'),
  ],
  {
    cwd: path.join(backend, 'public'),
    env: childEnv,
    stdio: ['ignore', 'ignore', 'pipe'],
  },
);
const stop = () => {
  server.kill();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
// Only PHP errors are shown (the built-in server logs every request on stderr).
server.stderr.on('data', (chunk) => {
  for (const line of chunk.toString().split(/\r?\n/)) if (/PHP (Fatal|Warning|Parse|Notice)/.test(line)) console.error(line);
});
server.on('exit', (code) => process.exit(code ?? 0));
const proxy = (req, res) => {
  const upstream = http.request(
    {
      host: '127.0.0.1',
      port: PHP_PORT,
      method: req.method,
      path: req.url,
      headers: { ...req.headers, connection: 'close' },
      agent: false,
    },
    (up) => {
      res.writeHead(up.statusCode ?? 502, up.rawHeaders);
      up.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502);
    res.end();
  });
  req.pipe(upstream);
};
// Both loopback addresses ("localhost" may resolve to either; Windows retries a refused one for ~2 s). Never 0.0.0.0.
for (const host of ['127.0.0.1', '::1']) http.createServer(proxy).listen(API_PORT, host);
console.log(`Throwaway Stride API on http://localhost:${API_PORT} (data in ${root})`);
