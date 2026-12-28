import { stat } from 'node:fs/promises';
import { DuckDBInstance } from '@duckdb/node-api';
import { getMotherduckToJsType } from '@evidence/core/connectors/motherduck/type-mapping';
import { normalizeSparklineRows } from '@evidence/core/connectors/normalize-sparkline-rows';
import { normalizeNumericRows } from '@evidence/core/connectors/postgres/normalize-numeric-rows';
import type { QueryResult } from './types';

function normalizeValue(value: unknown): unknown {
	if (typeof value === 'bigint') {
		return Number.isSafeInteger(Number(value)) ? Number(value) : value.toString();
	}
	if (value instanceof Date) return value.toISOString();
	if (Array.isArray(value)) return value.map(normalizeValue);
	if (value && typeof value === 'object') return value.toString();
	return value;
}

export async function executeDuckdbQuery(
	sql: string,
	config: { file: string }
): Promise<QueryResult> {
	if (!(await stat(config.file)).isFile()) {
		throw new Error(`DuckDB database is not a file: ${config.file}`);
	}
	const instance = await DuckDBInstance.create(config.file, { access_mode: 'READ_ONLY' });
	try {
		const connection = await instance.connect();
		try {
			const reader = await connection.runAndReadAll(sql);
			const names = reader.columnNames();
			const columns = reader.columnTypes().map((type, i) => {
				const clickhouseType = type.toString();
				return { name: names[i], clickhouseType, jsType: getMotherduckToJsType(clickhouseType) };
			});
			const rows: Record<string, unknown>[] = reader
				.getRows()
				.map((values) =>
					Object.fromEntries(values.map((value, i) => [names[i], normalizeValue(value)]))
				);
			normalizeNumericRows(
				rows,
				new Set(columns.filter((column) => column.jsType === 'number').map((column) => column.name))
			);
			normalizeSparklineRows(rows, columns);
			return { rows, columns };
		} finally {
			connection.closeSync();
		}
	} finally {
		instance.closeSync();
	}
}
