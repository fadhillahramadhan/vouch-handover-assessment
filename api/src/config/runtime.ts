export const runtime = {
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '0.0.0.0',
  production: process.env.NODE_ENV === 'production',
  databaseUrl: process.env.MYSQL_URL,
  sessionSecret: process.env.SESSION_SECRET ?? '',
  trustProxy: process.env.TRUST_PROXY === '1',
  reviewerPassword: process.env.HOST === '127.0.0.1' && process.env.NODE_ENV === 'development'
    && process.env.ENABLE_REVIEWER_LOGIN === '1' ? process.env.VOUCH_REVIEWER_PASSWORD : undefined,
}
