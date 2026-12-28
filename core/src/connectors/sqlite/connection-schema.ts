import { z } from 'zod';

/** File-backed SQLite is available only to the local CLI. */
export const sqliteConnectionSchema = z.object({
	type: z.literal('sqlite'),
	file: z.string().min(1)
});

export type SqliteConnection = z.infer<typeof sqliteConnectionSchema>;
