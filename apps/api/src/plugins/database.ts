import fp from 'fastify-plugin';
import { FastifyInstance } from 'fastify';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../db/schema.js';
import { config } from '../config.js';

export type Database = ReturnType<typeof drizzle<typeof schema>>;

declare module 'fastify' {
  interface FastifyInstance {
    db: Database;
    pgPool: Pool;
  }
}

async function databasePlugin(fastify: FastifyInstance): Promise<void> {
  const pool = new Pool({
    connectionString: config.DATABASE_URL,
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  // Verify connectivity on startup
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
  } finally {
    client.release();
  }

  const db = drizzle(pool, { schema, logger: config.NODE_ENV === 'development' });

  fastify.decorate('db', db);
  fastify.decorate('pgPool', pool);

  fastify.addHook('onClose', async () => {
    await pool.end();
    fastify.log.info('PostgreSQL pool closed');
  });

  fastify.log.info('PostgreSQL connected');
}

export default fp(databasePlugin, {
  name: 'database',
});
