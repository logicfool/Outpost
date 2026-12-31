import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const required = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'];
for (const name of required)
  if (!process.env[name]) throw new Error(`${name} is required`);

const configPath = new URL('./wrangler.toml', import.meta.url);
const command = (args) => {
  const result = spawnSync('npx', ['wrangler', ...args], {
    cwd: new URL('.', import.meta.url),
    env: process.env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.status !== 0)
    throw new Error(`wrangler ${args.join(' ')} failed\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
};
let config = existsSync(configPath) ? readFileSync(configPath, 'utf8') : '';
if (!/^id\s*=\s*"[^"]+"/m.test(config)) {
  let id;
  try {
    const output = command(['kv', 'namespace', 'list']);
    const jsonText = /\[[\s\S]*\]/.exec(output)?.[0];
    const namespaces = jsonText ? JSON.parse(jsonText) : [];
    if (Array.isArray(namespaces)) id = namespaces.find((row) => row?.title === 'OUTPOST_KV')?.id;
  } catch {}
  if (!id) {
    const output = command(['kv', 'namespace', 'create', 'OUTPOST_KV']);
    id = /"id"\s*:\s*"([^"]+)"|id\s*=\s*"([^"]+)"|id:\s*([A-Za-z0-9]+)/.exec(output)?.slice(1).find(Boolean);
    if (!id) throw new Error(`Could not find the KV namespace id in wrangler output:\n${output}`);
  }
  config = `name = "outpost-cloud"
main = "worker.js"
compatibility_date = "2026-01-01"
workers_dev = true
account_id = "${process.env.CLOUDFLARE_ACCOUNT_ID}"

[[kv_namespaces]]
binding = "OUTPOST_KV"
id = "${id}"
`;
  writeFileSync(configPath, config);
}
const deployed = command(['deploy', '--config', 'wrangler.toml']);
console.log(deployed);
const url = /https:\/\/outpost-cloud\.[A-Za-z0-9.-]+\.workers\.dev/.exec(deployed)?.[0];
if (url) {
  console.log(`OUTPOST_CLOUD_URL=${url}`);
  if (process.env.GITHUB_OUTPUT)
    writeFileSync(process.env.GITHUB_OUTPUT, `cloud_url=${url}\n`, { flag: 'a' });
}
