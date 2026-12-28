import { z } from 'zod';

/** File-backed DuckDB is available only to the local CLI. */
export const duckdbConnectionSchema = z.object({
	type: z.literal('duckdb'),
	file: z.string().min(1)
});

export type DuckdbConnection = z.infer<typeof duckdbConnectionSchema>;
