import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * Runs Firestore Rules and Admin SDK Auth/Firestore Emulator suites sequentially
 * on isolated `demo-bazarmart-bd` so suites never collide on shared state.
 */
const SUITES = [
  {
    name: 'firestore.rules.emulator.test.ts',
    services: 'firestore',
    useProposedConfig: false,
  },
  {
    name: 'firestore.rules.commerce.emulator.test.ts',
    services: 'firestore',
    useProposedConfig: false,
  },
  {
    name: 'server/backend/firestoreEmulatorTx.test.ts',
    services: 'auth,firestore',
    useProposedConfig: true,
  },
];

let tempDir = '';
let tempConfigPath = '';

try {
  tempDir = mkdtempSync(join(tmpdir(), 'bm-emu-'));
  tempConfigPath = join(tempDir, 'firebase.emu.json');
  writeFileSync(
    tempConfigPath,
    JSON.stringify(
      {
        firestore: {
          rules: resolve('PROPOSED_commerce_batch01_firestore.rules'),
        },
        emulators: {
          auth: { port: 9099 },
          firestore: { port: 8080 },
          singleProjectMode: true,
        },
      },
      null,
      2
    )
  );

  for (const suite of SUITES) {
    console.log(`\n=== Running emulator suite: ${suite.name} (${suite.services}) ===`);
    const args = ['emulators:exec'];
    if (suite.useProposedConfig) {
      args.push('--config', tempConfigPath);
    }
    args.push(
      '--only',
      suite.services,
      '--project',
      'demo-bazarmart-bd',
      `npx tsx --test ${suite.name}`
    );

    const result = spawnSync('firebase', args, {
      stdio: 'inherit',
      env: process.env,
      shell: false,
    });
    if (result.error) {
      console.error(`Failed to launch emulator for ${suite.name}:`, result.error.message);
      process.exit(1);
    }
    if (result.status !== 0) {
      console.error(`Emulator suite failed: ${suite.name} (exit ${result.status})`);
      process.exit(result.status ?? 1);
    }
  }

  console.log('\nAll Firestore & Auth emulator suites passed sequentially.');
} finally {
  if (tempDir) {
    rmSync(tempDir, { recursive: true, force: true });
  }
  rmSync('firestore-debug.log', { force: true });
}
