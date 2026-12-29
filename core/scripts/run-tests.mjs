import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const coreRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const vitestManifestPath = require.resolve('vitest/package.json');
const vitest = resolve(dirname(vitestManifestPath), require(vitestManifestPath).bin.vitest);
const config = resolve(coreRoot, '..', 'vitest.config.ts');
const result = spawnSync(
	process.execPath,
	[vitest, 'run', '--config', config, ...process.argv.slice(2)],
	{
		cwd: coreRoot,
		stdio: 'inherit'
	}
);
if (result.error) throw result.error;
process.exit(result.status ?? 1);
