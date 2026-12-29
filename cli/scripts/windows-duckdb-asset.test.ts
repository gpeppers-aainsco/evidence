import { afterEach, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { duckdbDllManifest, stageWindowsDuckdbDll } from './windows-duckdb-asset';

let directory: string | undefined;

afterEach(async () => {
	if (directory) await rm(directory, { recursive: true, force: true });
	directory = undefined;
});

it('stages the Windows DLL and records the checksum of the published bytes', async () => {
	directory = await mkdtemp(join(tmpdir(), 'evidence-duckdb-release-'));
	const dist = join(directory, 'dist');
	const staging = join(directory, 'staging');
	await mkdir(dist);
	await mkdir(staging);
	await writeFile(join(dist, 'duckdb.dll'), 'duckdb-2.0.1-native-binary');
	const staged = stageWindowsDuckdbDll(dist, staging);
	expect(await readFile(staged, 'utf8')).toBe('duckdb-2.0.1-native-binary');
	expect(duckdbDllManifest('https://example.test/duckdb.dll', staged)).toEqual({
		url: 'https://example.test/duckdb.dll',
		sha256: '8a0b7238b26da6ea62530f74acc286d2152e6f857d1183f81f091ab7f7b27bff'
	});
});

it('fails release staging when the Windows DLL is missing', async () => {
	directory = await mkdtemp(join(tmpdir(), 'evidence-duckdb-release-'));
	const staging = join(directory, 'staging');
	await mkdir(staging);
	expect(() => stageWindowsDuckdbDll(directory!, staging)).toThrow(/duckdb\.dll.*not found/);
});
