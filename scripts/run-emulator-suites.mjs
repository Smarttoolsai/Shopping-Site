import { spawnSync } from 'node:child_process';

/**
 * Runs Firestore Rules emulator suites sequentially so each suite starts with
 * an isolated emulator state on `demo-bazarmart-bd` (preventing cross-suite
 * data/rules collisions).
 */
const SUITES = [
  'firestore.rules.emulator.test.ts',
  'firestore.rules.commerce.emulator.test.ts',
];

for (const suite of SUITES) {
  console.log(`\n=== Running emulator suite: ${suite} ===`);
  const result = spawnSync(
    'firebase',
    [
      'emulators:exec',
      '--only',
      'firestore',
      '--project',
      'demo-bazarmart-bd',
      `npx tsx --test ${suite}`,
    ],
    {
      stdio: 'inherit',
      env: process.env,
      shell: false,
    }
  );
  if (result.error) {
    console.error(`Failed to launch emulator for ${suite}:`, result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`Emulator suite failed: ${suite} (exit ${result.status})`);
    process.exit(result.status ?? 1);
  }
}

console.log('\nAll Firestore emulator suites passed sequentially.');
