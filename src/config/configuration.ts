export default () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '3000', 10),
  // CORS compara el origen exacto: una barra final bloquearía al frontend
  frontendUrl: (process.env.FRONTEND_URL ?? 'http://localhost:4200').replace(
    /\/+$/,
    '',
  ),
  ai: {
    baseUrl:
      process.env.AI_BASE_URL ??
      'https://generativelanguage.googleapis.com/v1beta/openai',
    apiKey: process.env.AI_API_KEY ?? '',
    models: (
      process.env.AI_MODELS ??
      'gemini-3-flash-preview,gemini-3.5-flash-lite,gemini-3.1-flash-lite-preview,gemini-4-hydrogen'
    )
      .split(',')
      .map((model) => model.trim())
      .filter(Boolean),
    reasoningEffort: process.env.AI_REASONING_EFFORT ?? 'low',
  },
  images: {
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID ?? '',
    apiToken: process.env.CLOUDFLARE_API_TOKEN ?? '',
    model:
      process.env.CLOUDFLARE_IMAGE_MODEL ??
      '@cf/black-forest-labs/flux-2-klein-4b',
  },
  database: {
    host: process.env.DB_HOST ?? 'localhost',
    port: parseInt(process.env.DB_PORT ?? '5432', 10),
    username: process.env.DB_USERNAME ?? 'postgres',
    password: process.env.DB_PASSWORD ?? 'postgres',
    name: process.env.DB_NAME ?? 'back_base_nest',
    synchronize: process.env.TYPEORM_SYNC === 'true',
    runMigrations: process.env.TYPEORM_RUN_MIGRATIONS === 'true',
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
    accessCookieMaxAgeMs: parseInt(
      process.env.JWT_ACCESS_COOKIE_MAX_AGE_MS ?? '900000',
      10,
    ),
    refreshCookieMaxAgeMs: parseInt(
      process.env.JWT_REFRESH_COOKIE_MAX_AGE_MS ?? '604800000',
      10,
    ),
  },
  cookie: {
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: (process.env.COOKIE_SAME_SITE ?? 'strict') as
      | 'strict'
      | 'lax'
      | 'none',
  },
  security: {
    maxLoginAttempts: parseInt(process.env.MAX_LOGIN_ATTEMPTS ?? '5', 10),
    lockoutMinutes: parseInt(process.env.LOCKOUT_MINUTES ?? '15', 10),
  },
  throttle: {
    loginLimit: parseInt(process.env.THROTTLE_LOGIN_LIMIT ?? '5', 10),
    loginTtlMs: parseInt(process.env.THROTTLE_LOGIN_TTL_MS ?? '60000', 10),
  },
  logging: {
    level: process.env.LOG_LEVEL ?? 'info',
  },
  seed: {
    adminEmail: process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com',
    adminPassword: process.env.SEED_ADMIN_PASSWORD ?? 'Admin123!',
  },
});
