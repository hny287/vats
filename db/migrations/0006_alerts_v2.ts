import { sql, type Kysely } from 'kysely';

// Regressions that track one problem over time (repeats update it, recovery resolves it), rules with severity and scope,
// and a reviewer's note on overridden judgments.
export async function up(db: Kysely<unknown>) {
  await db.schema.alterTable('alerts')
    .addColumn('rule_id', 'text', (c) => c.references('alert_rules.id').onDelete('set null'))
    .addColumn('occurrences', 'integer', (c) => c.notNull().defaultTo(1))
    .addColumn('last_seen_at', 'timestamptz')
    .addColumn('resolved_note', 'text')
    .execute();
  await db.schema.alterTable('alert_rules')
    .addColumn('severity', 'text', (c) => c.notNull().defaultTo('medium').check(sql`severity in ('high','medium','low')`))
    .addColumn('target_id', 'text', (c) => c.references('agents.id').onDelete('cascade'))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema.alterTable('reviews').addColumn('note', 'text').execute();
  // Existing data: the Safety rule is high severity; link Safety alerts to it and fold duplicates into the latest one.
  await sql`update alert_rules set severity = 'high' where condition ? 'category'`.execute(db);
  await sql`update alerts a set rule_id = r.id, last_seen_at = a.created_at from alert_rules r where r.condition ? 'category' and a.title like '% failed'`.execute(db);
  await sql`with g as (select target_id, title, max(created_at) latest, count(*) n from alerts where state <> 'resolved' group by 1, 2 having count(*) > 1)
            update alerts a set occurrences = g.n from g where a.target_id = g.target_id and a.title = g.title and a.created_at = g.latest`.execute(db);
  await sql`delete from alerts a using (select target_id, title, max(created_at) latest from alerts where state <> 'resolved' group by 1, 2) g
            where a.target_id = g.target_id and a.title = g.title and a.state <> 'resolved' and a.created_at < g.latest`.execute(db);
}
export async function down(db: Kysely<unknown>) {
  await db.schema.alterTable('reviews').dropColumn('note').execute();
  await db.schema.alterTable('alert_rules').dropColumn('severity').dropColumn('target_id').dropColumn('created_at').execute();
  await db.schema.alterTable('alerts').dropColumn('rule_id').dropColumn('occurrences').dropColumn('last_seen_at').dropColumn('resolved_note').execute();
}
