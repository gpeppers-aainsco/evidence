import { afterEach, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { executeSqliteQuery } from './sqlite';

let directory: string | undefined;

afterEach(async () => {
	if (directory) await rm(directory, { recursive: true, force: true });
	directory = undefined;
});

it('reads a local database with column metadata and refuses writes', async () => {
	directory = await mkdtemp(path.join(tmpdir(), 'evidence-sqlite-'));
	const file = path.join(directory, 'report.sqlite');
	const setup = new DatabaseSync(file);
	setup.exec('CREATE TABLE orders (id INTEGER, amount REAL); INSERT INTO orders VALUES (1, 12.5)');
	setup.close();
	const config = { file };
	expect(await executeSqliteQuery('SELECT id, amount FROM orders', config)).toMatchObject({
		rows: [{ id: 1, amount: 12.5 }],
		columns: [
			{ name: 'id', jsType: 'number' },
			{ name: 'amount', jsType: 'number' }
		]
	});
	await expect(executeSqliteQuery('INSERT INTO orders VALUES (2, 8)', config)).rejects.toThrow();
});
