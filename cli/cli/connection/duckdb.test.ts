import { afterEach, expect, it } from 'vitest';
import { DuckDBInstance } from '@duckdb/node-api';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { executeDuckdbQuery } from './duckdb';

let directory: string | undefined;

async function createDatabase(sql: string): Promise<string> {
	directory = await mkdtemp(path.join(tmpdir(), 'evidence-duckdb-'));
	const file = path.join(directory, 'report.duckdb');
	const setup = await DuckDBInstance.create(file);
	try {
		const connection = await setup.connect();
		try {
			await connection.run(sql);
		} finally {
			connection.closeSync();
		}
	} finally {
		setup.closeSync();
	}
	return file;
}

afterEach(async () => {
	if (directory) await rm(directory, { recursive: true, force: true });
	directory = undefined;
});

it('reads a local DuckDB file with types and refuses writes', async () => {
	const file = await createDatabase('CREATE TABLE orders AS SELECT 1 AS id, 12.5 AS amount');

	const config = { file };
	expect(await executeDuckdbQuery('SELECT id, amount FROM orders', config)).toMatchObject({
		rows: [{ id: 1, amount: 12.5 }],
		columns: [
			{ name: 'id', jsType: 'number' },
			{ name: 'amount', jsType: 'number' }
		]
	});
	await expect(executeDuckdbQuery('INSERT INTO orders VALUES (2, 8)', config)).rejects.toThrow();
});

it('uses DuckDB 2.0 SQL semantics for local reports', async () => {
	const config = { file: await createDatabase('CREATE TABLE sample AS SELECT 1 AS id') };
	const result = await executeDuckdbQuery(
		"SELECT version() AS engine_version, list_transform([1, 2], lambda x: x + 1)::VARCHAR AS mapped, 'abc' ~ 'b' AS partial_regex, 'abc' ~ '^b$' AS anchored_regex, 2 * 3! AS factorial, typeof(X'AB') AS hex_type, typeof(B'101') AS bit_type",
		config
	);
	expect(result.rows[0]).toMatchObject({
		engine_version: 'v2.0.1',
		mapped: '[2, 3]',
		partial_regex: true,
		anchored_regex: false,
		factorial: 12,
		hex_type: 'BLOB',
		bit_type: 'BIT'
	});
	await expect(
		executeDuckdbQuery('SELECT list_transform([1, 2], x -> x + 1)', config)
	).rejects.toThrow();
	await expect(executeDuckdbQuery('SELECT 1 // 0', config)).rejects.toThrow();
	await expect(executeDuckdbQuery('SELECT 1 % 0', config)).rejects.toThrow();
});

it('reads a DuckDB 1.4 file, including NULL-filtered rows and stored views', async () => {
	directory = await mkdtemp(path.join(tmpdir(), 'evidence-duckdb-legacy-'));
	const file = path.join(directory, 'legacy.duckdb');
	await copyFile(path.join(import.meta.dirname, 'fixtures', 'duckdb-1.4.5.duckdb'), file);
	const config = { file };
	expect(
		(await executeDuckdbQuery('SELECT id, amount FROM legacy_orders WHERE note IS NULL', config))
			.rows
	).toEqual([{ id: 1, amount: 12.5 }]);
	expect(
		(await executeDuckdbQuery('SELECT id, amount FROM legacy_view ORDER BY id', config)).rows
	).toEqual([
		{ id: 1, amount: 12.5 },
		{ id: 2, amount: 8.25 }
	]);
});
