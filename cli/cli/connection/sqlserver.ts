// Direct SQL Server / Azure SQL (T-SQL) query execution from connection.yaml.

import { execFileSync } from 'node:child_process';
import sql from 'mssql';
import { mapMssqlColumns } from '@evidence/core/connectors/mssql/map-columns';
import { normalizeDateRows } from '@evidence/core/connectors/mssql/normalize-date-rows';
import { normalizeSparklineRows } from '@evidence/core/connectors/normalize-sparkline-rows';
import type {
	SqlServerCliCredentials,
	SqlServerCredentials,
	SqlServerWindowsCredentials
} from '@evidence/core/connectors/sqlserver/credentials';
import type { QueryColumn, QueryResult } from './types';

// `pending` dedups concurrent first callers onto one pool build.
let cached: { key: string; pool: sql.ConnectionPool } | null = null;
let pending: { key: string; promise: Promise<sql.ConnectionPool> } | null = null;

function configKey(c: SqlServerCliCredentials): string {
	// Secrets + CA included so rotating them invalidates the cache (not a security boundary).
	return JSON.stringify([
		c.authentication ?? 'sql',
		c.server,
		c.port,
		c.authentication === 'windows' ? '' : c.user,
		c.authentication === 'windows' ? '' : c.password,
		c.database,
		c.encrypt,
		c.trustServerCertificate,
		c.authentication === 'windows' ? '' : (c.ca ?? '')
	]);
}

function buildSqlLoginConfig(c: SqlServerCredentials): sql.config {
	return {
		server: c.server,
		database: c.database,
		port: c.port,
		authentication: { type: 'default', options: { userName: c.user, password: c.password } },
		options: {
			encrypt: c.encrypt,
			trustServerCertificate: c.trustServerCertificate,
			useUTC: true,
			...(c.ca ? { cryptoCredentialsDetails: { ca: c.ca } } : {})
		},
		pool: { min: 0, max: 5, idleTimeoutMillis: 5 * 60_000 },
		connectionTimeout: 30_000,
		requestTimeout: 120_000
	};
}

const ODBC_DRIVER = 'ODBC Driver 18 for SQL Server';
const ODBC_INSTALL_URL =
	'https://learn.microsoft.com/sql/connect/odbc/download-odbc-driver-for-sql-server';

function assertOdbcDriver18Available(): void {
	try {
		execFileSync(
			'reg.exe',
			['query', 'HKLM\\SOFTWARE\\ODBC\\ODBCINST.INI\\ODBC Drivers', '/v', ODBC_DRIVER],
			{ stdio: 'ignore', windowsHide: true }
		);
	} catch {
		throw new Error(
			`Windows authentication requires ${ODBC_DRIVER}. Install it from ${ODBC_INSTALL_URL} and retry.`
		);
	}
}

function buildWindowsConfig(c: SqlServerWindowsCredentials): sql.config {
	return {
		server: c.server,
		database: c.database,
		port: c.port,
		driver: ODBC_DRIVER,
		options: { trustedConnection: true, encrypt: c.encrypt, useUTC: true },
		// node-mssql builds and escapes the variable ODBC fields first. Append only
		// fixed values: its msnodesqlv8 adapter does not map trustServerCertificate.
		beforeConnect: (connection: unknown) => {
			const odbc = connection as { conn_str: string };
			odbc.conn_str += `;TrustServerCertificate=${c.trustServerCertificate ? 'Yes' : 'No'}`;
		},
		pool: { min: 0, max: 5, idleTimeoutMillis: 5 * 60_000 },
		connectionTimeout: 30_000,
		requestTimeout: 120_000
	};
}

async function getPool(config: SqlServerCliCredentials): Promise<sql.ConnectionPool> {
	const key = configKey(config);
	if (cached?.key === key) return cached.pool;
	if (pending?.key === key) return pending.promise;

	const stale = cached;
	const promise = (async () => {
		try {
			if (stale) {
				cached = null;
				stale.pool.close().catch(() => {});
			}
			let pool: sql.ConnectionPool;
			if (config.authentication === 'windows') {
				assertOdbcDriver18Available();
				const windowsSql = (await import('mssql/msnodesqlv8')).default;
				pool = new windowsSql.ConnectionPool(buildWindowsConfig(config));
			} else {
				pool = new sql.ConnectionPool(buildSqlLoginConfig(config));
			}
			await pool.connect();
			cached = { key, pool };
			return pool;
		} finally {
			if (pending?.key === key) pending = null;
		}
	})();
	pending = { key, promise };
	return promise;
}

export async function executeSqlServerQuery(
	sqlText: string,
	config: SqlServerCliCredentials
): Promise<QueryResult> {
	const pool = await getPool(config);

	let rows: Record<string, unknown>[];
	let columns: QueryColumn[];
	try {
		const result = await pool.request().query(sqlText);
		rows = (result.recordset as unknown as Record<string, unknown>[]) ?? [];
		columns = mapMssqlColumns(result.recordset?.columns);
	} catch (e) {
		throw new Error(e instanceof Error ? e.message : 'SQL Server query failed');
	}

	const dateColumns = new Set(columns.filter((c) => c.jsType === 'date').map((c) => c.name));
	normalizeDateRows(rows, dateColumns);
	normalizeSparklineRows(rows, columns);

	return { rows, columns };
}
