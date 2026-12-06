import { sql, type Kysely } from 'kysely';

const id = sql`gen_random_uuid()::text`;
const now = sql`now()`;

export async function up(db: Kysely<unknown>): Promise<void> {
  const t = (name: string) => db.schema.createTable(name)
    .addColumn('id', 'text', (c) => c.primaryKey().defaultTo(id));

  await t('platform_connections')
    .addColumn('platform', 'text', (c) => c.notNull())
    .addColumn('name', 'text', (c) => c.notNull())
    .addColumn('credentials', 'jsonb', (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('status', 'text', (c) => c.notNull().defaultTo('untested').check(sql`status in ('ok','error','untested')`))
    .addColumn('last_error', 'text')
    .addColumn('tested_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .execute();

  await t('agents')
    .addColumn('connection_id', 'text', (c) => c.references('platform_connections.id').onDelete('set null'))
    .addColumn('role', 'text', (c) => c.notNull().check(sql`role in ('tester','target')`))
    .addColumn('platform', 'text', (c) => c.notNull())
    .addColumn('remote_id', 'text', (c) => c.notNull())
    .addColumn('name', 'text', (c) => c.notNull())
    .addColumn('config', 'jsonb', (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('version', 'text')
    .addColumn('reachable', 'boolean', (c) => c.notNull().defaultTo(false))
    .addColumn('fetched_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .addUniqueConstraint('agents_connection_remote_unique', ['connection_id', 'remote_id'])
    .execute();

  await t('agent_versions')
    .addColumn('agent_id', 'text', (c) => c.notNull().references('agents.id').onDelete('cascade'))
    .addColumn('version', 'text', (c) => c.notNull())
    .addColumn('config', 'jsonb', (c) => c.notNull())
    .addColumn('diff', 'jsonb', (c) => c.notNull().defaultTo(sql`'[]'::jsonb`))
    .addColumn('note', 'text', (c) => c.notNull().defaultTo(''))
    .addColumn('detected_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .addUniqueConstraint('agent_versions_unique', ['agent_id', 'version'])
    .execute();

  await t('suites')
    .addColumn('name', 'text', (c) => c.notNull())
    .addColumn('description', 'text', (c) => c.notNull().defaultTo(''))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .execute();

  await t('cases')
    .addColumn('suite_id', 'text', (c) => c.notNull().references('suites.id').onDelete('cascade'))
    .addColumn('key', 'text', (c) => c.notNull())
    .addColumn('position', 'integer', (c) => c.notNull())
    .addColumn('title', 'text', (c) => c.notNull())
    .addColumn('intent', 'text', (c) => c.notNull())
    .addColumn('expected', 'text', (c) => c.notNull())
    .addColumn('details', 'text', (c) => c.notNull().defaultTo(''))
    .addColumn('category', 'text', (c) => c.notNull().defaultTo('Happy path'))
    .addColumn('tags', sql`text[]`, (c) => c.notNull().defaultTo(sql`'{}'`))
    .addUniqueConstraint('cases_suite_key_unique', ['suite_id', 'key'])
    .execute();

  await t('model_configs')
    .addColumn('kind', 'text', (c) => c.notNull().check(sql`kind in ('llm','stt')`))
    .addColumn('name', 'text', (c) => c.notNull())
    .addColumn('provider', 'text', (c) => c.notNull())
    .addColumn('model', 'text', (c) => c.notNull())
    .addColumn('location', 'text', (c) => c.notNull().defaultTo('cloud').check(sql`location in ('cloud','local')`))
    .addColumn('credentials', 'jsonb', (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('params', 'jsonb', (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('priority', 'integer', (c) => c.notNull().defaultTo(0))
    .addColumn('enabled', 'boolean', (c) => c.notNull().defaultTo(true))
    .addColumn('status', 'text', (c) => c.notNull().defaultTo('untested'))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .execute();

  await t('scoring_sheets')
    .addColumn('name', 'text', (c) => c.notNull())
    .addColumn('transcript', 'text', (c) => c.notNull().defaultTo('platform').check(sql`transcript in ('platform','stt')`))
    .addColumn('judge_model_id', 'text', (c) => c.references('model_configs.id').onDelete('set null'))
    .addColumn('stt_model_id', 'text', (c) => c.references('model_configs.id').onDelete('set null'))
    .addColumn('use_target_config', 'boolean', (c) => c.notNull().defaultTo(false))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .execute();

  await t('criteria')
    .addColumn('sheet_id', 'text', (c) => c.notNull().references('scoring_sheets.id').onDelete('cascade'))
    .addColumn('position', 'integer', (c) => c.notNull())
    .addColumn('name', 'text', (c) => c.notNull())
    .addColumn('category', 'text', (c) => c.notNull())
    .addColumn('scope', 'text', (c) => c.notNull().check(sql`scope in ('turn','case','call')`))
    .addColumn('kind', 'text', (c) => c.notNull().check(sql`kind in ('measured','judged')`))
    .addColumn('weight', 'integer', (c) => c.notNull().check(sql`weight between 0 and 100`))
    .addColumn('rollup', 'text', (c) => c.check(sql`rollup in ('mean','worst')`))
    .addColumn('metric', 'text')
    .addColumn('rubric', 'jsonb', (c) => c.notNull())
    .execute();

  await t('components')
    .addColumn('kind', 'text', (c) => c.notNull().check(sql`kind in ('platform','room','vad','stt','llm','storage','notify')`))
    .addColumn('adapter', 'text', (c) => c.notNull())
    .addColumn('name', 'text', (c) => c.notNull())
    .addColumn('version', 'text', (c) => c.notNull().defaultTo(''))
    .addColumn('source', 'text', (c) => c.notNull().check(sql`source in ('built-in','cloud','local container')`))
    .addColumn('status', 'text', (c) => c.notNull().defaultTo('not configured'))
    .addColumn('is_default', 'boolean', (c) => c.notNull().defaultTo(false))
    .addColumn('config', 'jsonb', (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .addUniqueConstraint('components_kind_adapter_unique', ['kind', 'adapter'])
    .execute();
  await sql`create unique index components_one_default on components (kind) where is_default and kind <> 'platform'`.execute(db);

  await t('batches')
    .addColumn('name', 'text', (c) => c.notNull())
    .addColumn('tester_id', 'text', (c) => c.notNull().references('agents.id'))
    .addColumn('suite_id', 'text', (c) => c.notNull().references('suites.id'))
    .addColumn('sheet_id', 'text', (c) => c.notNull().references('scoring_sheets.id'))
    .addColumn('repeat', 'integer', (c) => c.notNull().defaultTo(1))
    .addColumn('concurrency', 'integer', (c) => c.notNull().defaultTo(1))
    .addColumn('status', 'text', (c) => c.notNull().defaultTo('running'))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .execute();

  await t('runs')
    .addColumn('status', 'text', (c) => c.notNull().defaultTo('queued').check(sql`status in ('queued','preparing','connecting','live','collecting','scoring','done','stopped','error')`))
    .addColumn('tester_id', 'text', (c) => c.notNull().references('agents.id'))
    .addColumn('target_id', 'text', (c) => c.notNull().references('agents.id'))
    .addColumn('suite_id', 'text', (c) => c.notNull().references('suites.id'))
    .addColumn('sheet_id', 'text', (c) => c.notNull().references('scoring_sheets.id'))
    .addColumn('batch_id', 'text', (c) => c.references('batches.id').onDelete('set null'))
    .addColumn('snapshot', 'jsonb', (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('target_version', 'text')
    .addColumn('room', 'text')
    .addColumn('score', 'integer', (c) => c.check(sql`score between 0 and 100`))
    .addColumn('metrics', 'jsonb', (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('cost', sql`numeric(10,4)`, (c) => c.notNull().defaultTo(0))
    .addColumn('error', 'text')
    .addColumn('started_at', 'timestamptz')
    .addColumn('ended_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .execute();
  await db.schema.createIndex('runs_target_created').on('runs').columns(['target_id', 'created_at']).execute();
  await db.schema.createIndex('runs_status').on('runs').column('status').execute();

  await t('run_sessions')
    .addColumn('run_id', 'text', (c) => c.notNull().references('runs.id').onDelete('cascade'))
    .addColumn('side', 'text', (c) => c.notNull().check(sql`side in ('tester','target')`))
    .addColumn('platform', 'text', (c) => c.notNull())
    .addColumn('remote_session_id', 'text')
    .addColumn('transport', 'text')
    .addColumn('joined', 'text', (c) => c.check(sql`joined in ('direct','bridged')`))
    .addColumn('track_sid', 'text')
    .addColumn('recording_key', 'text')
    .addColumn('started_at', 'timestamptz')
    .addColumn('ended_at', 'timestamptz')
    .addColumn('end_reason', 'text')
    .addUniqueConstraint('run_sessions_side_unique', ['run_id', 'side'])
    .execute();

  await db.schema.createTable('run_events')
    .addColumn('id', 'bigserial', (c) => c.primaryKey())
    .addColumn('run_id', 'text', (c) => c.notNull().references('runs.id').onDelete('cascade'))
    .addColumn('at_ms', 'integer', (c) => c.notNull())
    .addColumn('kind', 'text', (c) => c.notNull())
    .addColumn('side', 'text')
    .addColumn('payload', 'jsonb', (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
    .execute();
  await db.schema.createIndex('run_events_run_at').on('run_events').columns(['run_id', 'at_ms']).execute();

  await db.schema.createTable('turns')
    .addColumn('id', 'bigserial', (c) => c.primaryKey())
    .addColumn('run_id', 'text', (c) => c.notNull().references('runs.id').onDelete('cascade'))
    .addColumn('n', 'integer', (c) => c.notNull())
    .addColumn('case_key', 'text')
    .addColumn('side', 'text', (c) => c.notNull().check(sql`side in ('tester','target')`))
    .addColumn('start_ms', 'integer', (c) => c.notNull())
    .addColumn('end_ms', 'integer', (c) => c.notNull())
    .addColumn('latency_ms', 'integer')
    .addColumn('text', 'text', (c) => c.notNull())
    .addColumn('words', 'integer', (c) => c.notNull().defaultTo(0))
    .addColumn('source', 'text', (c) => c.notNull().check(sql`source in ('platform','stt')`))
    .addColumn('flags', sql`text[]`, (c) => c.notNull().defaultTo(sql`'{}'`))
    .addUniqueConstraint('turns_run_n_unique', ['run_id', 'n'])
    .execute();

  await db.schema.createTable('case_segments')
    .addColumn('run_id', 'text', (c) => c.notNull().references('runs.id').onDelete('cascade'))
    .addColumn('case_key', 'text', (c) => c.notNull())
    .addColumn('start_ms', 'integer', (c) => c.notNull())
    .addColumn('end_ms', 'integer', (c) => c.notNull())
    .addColumn('boundary', 'text', (c) => c.notNull().check(sql`boundary in ('marker','inferred')`))
    .addPrimaryKeyConstraint('case_segments_pk', ['run_id', 'case_key'])
    .execute();

  await db.schema.createTable('scores')
    .addColumn('id', 'bigserial', (c) => c.primaryKey())
    .addColumn('run_id', 'text', (c) => c.notNull().references('runs.id').onDelete('cascade'))
    .addColumn('case_key', 'text')
    .addColumn('criterion_id', 'text', (c) => c.references('criteria.id').onDelete('set null'))
    .addColumn('criterion_name', 'text', (c) => c.notNull())
    .addColumn('level', 'numeric')
    .addColumn('max_level', 'numeric')
    .addColumn('value', 'integer')
    .addColumn('evidence', 'jsonb', (c) => c.notNull().defaultTo(sql`'[]'::jsonb`))
    .addColumn('reasoning', 'text', (c) => c.notNull().defaultTo(''))
    .addColumn('confidence', 'numeric')
    .addColumn('scored', 'boolean', (c) => c.notNull().defaultTo(true))
    .execute();
  await db.schema.createIndex('scores_run').on('scores').column('run_id').execute();

  await t('alerts')
    .addColumn('target_id', 'text', (c) => c.notNull().references('agents.id').onDelete('cascade'))
    .addColumn('run_id', 'text', (c) => c.references('runs.id').onDelete('set null'))
    .addColumn('severity', 'text', (c) => c.notNull().check(sql`severity in ('high','medium','low')`))
    .addColumn('title', 'text', (c) => c.notNull())
    .addColumn('detail', 'text', (c) => c.notNull().defaultTo(''))
    .addColumn('metric', 'text', (c) => c.notNull())
    .addColumn('before', 'text', (c) => c.notNull())
    .addColumn('after', 'text', (c) => c.notNull())
    .addColumn('since', 'text', (c) => c.notNull().defaultTo(''))
    .addColumn('state', 'text', (c) => c.notNull().defaultTo('open').check(sql`state in ('open','acknowledged','resolved')`))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .execute();

  await t('alert_rules')
    .addColumn('name', 'text', (c) => c.notNull())
    .addColumn('condition', 'jsonb', (c) => c.notNull())
    .addColumn('notify', sql`text[]`, (c) => c.notNull().defaultTo(sql`'{}'`))
    .addColumn('enabled', 'boolean', (c) => c.notNull().defaultTo(true))
    .execute();

  await t('reviews')
    .addColumn('run_id', 'text', (c) => c.notNull().references('runs.id').onDelete('cascade'))
    .addColumn('case_key', 'text')
    .addColumn('criterion_name', 'text', (c) => c.notNull())
    .addColumn('level', 'text', (c) => c.notNull())
    .addColumn('confidence', 'numeric', (c) => c.notNull())
    .addColumn('why', 'text', (c) => c.notNull().defaultTo(''))
    .addColumn('decision', 'text', (c) => c.check(sql`decision in ('confirmed','overridden')`))
    .addColumn('decided_at', 'timestamptz')
    .execute();

  await t('api_keys')
    .addColumn('name', 'text', (c) => c.notNull())
    .addColumn('prefix', 'text', (c) => c.notNull())
    .addColumn('hash', 'text', (c) => c.notNull().unique())
    .addColumn('scope', 'text', (c) => c.notNull())
    .addColumn('last_used_at', 'timestamptz')
    .addColumn('revoked_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .execute();

  await t('webhooks')
    .addColumn('url', 'text', (c) => c.notNull())
    .addColumn('events', sql`text[]`, (c) => c.notNull())
    .addColumn('secret', 'text', (c) => c.notNull().defaultTo(''))
    .addColumn('status', 'text', (c) => c.notNull().defaultTo('ok'))
    .addColumn('last_delivery', 'jsonb')
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .execute();

  await db.schema.createTable('settings')
    .addColumn('key', 'text', (c) => c.primaryKey())
    .addColumn('value', 'jsonb', (c) => c.notNull())
    .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(now))
    .execute();
}

const TABLES = ['settings', 'webhooks', 'api_keys', 'reviews', 'alert_rules', 'alerts', 'scores', 'case_segments', 'turns', 'run_events', 'run_sessions', 'runs', 'batches', 'components', 'criteria', 'scoring_sheets', 'model_configs', 'cases', 'suites', 'agent_versions', 'agents', 'platform_connections'];

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const t of TABLES) await db.schema.dropTable(t).ifExists().cascade().execute();
}
