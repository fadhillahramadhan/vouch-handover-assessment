export const runtime = {
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '0.0.0.0',
  production: process.env.NODE_ENV === 'production',
  databaseUrl: process.env.MYSQL_URL,
  sessionSecret: process.env.SESSION_SECRET ?? '',
  trustProxy: process.env.TRUST_PROXY === '1',
}
