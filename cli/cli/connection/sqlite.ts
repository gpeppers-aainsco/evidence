import { stat } from 'node:fs/promises';
import { normalizeSparklineRows } from '@evidence/core/connectors/normalize-sparkline-rows';
import type { QueryResult } from './types';

type Statement = {
	all(): Record<string, unknown>[];
	columns?: () => { name: string }[];
	columnNames?: string[];
};
type Database = { prepare(sql: string): Statement; query?(sql: string): Statement; close(): void };

async function databaseFor(file: string): Promise<Database> {
	if (!(await stat(file)).isFile()) throw new Error(`SQLite database is not a file: ${file}`);
	let db: Database;
	if ((process.versions as Record<string, string | undefined>).bun) {
		const moduleName = 'bun:sqlite';
		const { Database } = await import(/* @vite-ignore */ moduleName);
		db = new Database(file, { readonly: true, create: false }) as Database;
	} else {
		const moduleName = 'node:sqlite';
		const { DatabaseSync } = await import(/* @vite-ignore */ moduleName);
		db = new DatabaseSync(file, { readOnly: true }) as Database;
	}
	return db;
}

function jsType(value: unknown): QueryResult['columns'][number]['jsType'] {
	if (typeof value === 'number' || typeof value === 'bigint') return 'number';
	if (typeof value === 'boolean') return 'boolean';
	if (value instanceof Date) return 'date';
	if (value instanceof Uint8Array) return 'object';
	if (typeof value === 'string') {
		return /^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}:\d{2})?$/.test(value) ? 'date' : 'string';
	}
	return 'unknown';
}

export async function executeSqliteQuery(
	sql: string,
	config: { file: string }
): Promise<QueryResult> {
	const db = await databaseFor(config.file);
	try {
		const statement = db.query ? db.query(sql) : db.prepare(sql);
		const rawRows = statement.all();
		const names =
			statement.columnNames ??
			statement.columns?.().map((column) => column.name) ??
			Object.keys(rawRows[0] ?? {});
		const columns = names.map((name) => {
			const value = rawRows.find((row) => row[name] != null)?.[name];
			const type = jsType(value);
			return { name, clickhouseType: type, jsType: type };
		});
		const rows = rawRows.map((row) =>
			Object.fromEntries(
				Object.entries(row).map(([key, value]) => [
					key,
					typeof value === 'bigint'
						? Number.isSafeInteger(Number(value))
							? Number(value)
							: value.toString()
						: value
				])
			)
		);
		normalizeSparklineRows(rows, columns);
		return { rows, columns };
	} finally {
		db.close();
	}
}
