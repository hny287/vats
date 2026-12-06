import { sql, type Kysely } from 'kysely';

// A rescore request: re-run scoring from the stored run, with the reviewer's reason passed to the judge.
export async function up(db: Kysely<unknown>) {
  await db.schema.createTable('run_rescores')
    .addColumn('id', 'text', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()::text`))
    .addColumn('run_id', 'text', (c) => c.notNull().references('runs.id').onDelete('cascade'))
    .addColumn('reason', 'text', (c) => c.notNull())
    .addColumn('requested_by', 'text', (c) => c.references('users.id').onDelete('set null'))
    .addColumn('status', 'text', (c) => c.notNull().defaultTo('queued').check(sql`status in ('queued','running','done','error')`))
    .addColumn('prev_score', 'integer')
    .addColumn('new_score', 'integer')
    .addColumn('error', 'text')
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addColumn('finished_at', 'timestamptz')
    .execute();
  await db.schema.createIndex('run_rescores_run').on('run_rescores').columns(['run_id', 'created_at']).execute();
}
export async function down(db: Kysely<unknown>) {
  await db.schema.dropTable('run_rescores').execute();
}
