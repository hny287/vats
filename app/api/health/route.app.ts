import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { VERSION } from '@/lib/version';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [{ runs }] = (await sql<{ runs: number }>`select count(*)::int as runs from runs`.execute(db)).rows;
    const migration = await db.selectFrom('kysely_migration' as never).select(sql<string>`max(name)`.as('name')).executeTakeFirst() as { name: string } | undefined;
    return Response.json({ ok: true, version: VERSION, db: 'up', runs, migration: migration?.name ?? null });
  } catch (e) {
    return Response.json({ ok: false, version: VERSION, db: 'down', error: (e as Error).message }, { status: 503 });
  }
}
