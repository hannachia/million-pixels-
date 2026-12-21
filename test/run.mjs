// npm test: start a fake Stripe API and the app on a throwaway data folder,
// then run the payment-flow tests against them.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const APP_PORT = process.env.TEST_PORT || '3399';
const FAKE_PORT = process.env.FAKE_STRIPE_PORT || '12111';
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mpp-test-'));
const env = {
  ...process.env,
  NODE_ENV: 'test',
  DATA_DIR: dataDir,
  PORT: APP_PORT,
  BASE_URL: `http://localhost:${APP_PORT}`,
  STRIPE_SECRET_KEY: 'sk_test_fake',
  STRIPE_WEBHOOK_SECRET: 'whsec_testsecret',
  STRIPE_API_BASE: `http://localhost:${FAKE_PORT}`,
  FAKE_STRIPE_PORT: FAKE_PORT,
  APP_URL: `http://localhost:${APP_PORT}`,
  FAKE_STRIPE_URL: `http://localhost:${FAKE_PORT}`,
  ADMIN_PASSWORD: 'testpw',
  ADMIN_EMAIL: 'Boss@Example.com',
  FREE_PIXELS_PER_VISITOR: '0', // the payment tests assume every pixel is paid; test/free.test.mjs covers the allowance
};

const children = [];
const start = (file, ready, e = env) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [file], { env: e, stdio: ['ignore', 'pipe', 'inherit'] });
  children.push(child);
  child.stdout.on('data', (d) => { if (String(d).includes(ready)) resolve(); });
  child.on('exit', (code) => reject(new Error(`${file} exited with ${code}`)));
});
const cleanup = () => {
  for (const c of children) c.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
};

let code = 1;
try {
  await start('test/fake-stripe.mjs', 'listening');
  await start('src/server.js', 'running at');
  const test = spawn(process.execPath, ['test/payments.test.mjs'], { env, stdio: 'inherit' });
  code = await new Promise((r) => test.on('exit', r));
  if (code === 0) {
    console.log('\nFree pixels');
    const freePort = String(Number(APP_PORT) + 1), freeDir = `${dataDir}-free`;
    const freeEnv = { ...env, PORT: freePort, BASE_URL: `http://localhost:${freePort}`, APP_URL: `http://localhost:${freePort}`, DATA_DIR: freeDir, FREE_PIXELS_PER_VISITOR: '3', TRUST_PROXY: '1' };
    await start('src/server.js', 'running at', freeEnv);
    const free = spawn(process.execPath, ['test/free.test.mjs'], { env: freeEnv, stdio: 'inherit' });
    code = await new Promise((r) => free.on('exit', r));
    fs.rmSync(freeDir, { recursive: true, force: true });
  }
  if (code === 0) {
    console.log('\nMedina map');
    const map = spawn(process.execPath, ['test/medina.test.mjs'], { stdio: 'inherit' });
    code = await new Promise((r) => map.on('exit', r));
  }
} catch (err) {
  console.error(err.message);
} finally {
  cleanup();
}
process.exit(code);
