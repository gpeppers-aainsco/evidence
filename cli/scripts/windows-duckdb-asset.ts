import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

export function stageWindowsDuckdbDll(distDir: string, stagingDir: string): string {
	const source = join(distDir, 'duckdb.dll');
	if (!existsSync(source)) throw new Error(`Build failed: ${source} not found`);
	const staged = join(stagingDir, 'duckdb.dll');
	copyFileSync(source, staged);
	return staged;
}

export function duckdbDllManifest(
	url: string,
	stagedPath: string
): { url: string; sha256: string } {
	return { url, sha256: createHash('sha256').update(readFileSync(stagedPath)).digest('hex') };
}
