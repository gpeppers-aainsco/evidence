import { afterEach, expect, it } from 'vitest';
import { DuckDBInstance } from '@duckdb/node-api';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { executeDuckdbQuery } from './duckdb';

let directory: string | undefined;

afterEach(async () => {
	if (directory) await rm(directory, { recursive: true, force: true });
	directory = undefined;
});

it('reads a local DuckDB file with types and refuses writes', async () => {
	directory = await mkdtemp(path.join(tmpdir(), 'evidence-duckdb-'));
	const file = path.join(directory, 'report.duckdb');
	const setup = await DuckDBInstance.create(file);
	try {
		const connection = await setup.connect();
		try {
			await connection.run('CREATE TABLE orders AS SELECT 1 AS id, 12.5 AS amount');
		} finally {
			connection.closeSync();
		}
	} finally {
		setup.closeSync();
	}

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
