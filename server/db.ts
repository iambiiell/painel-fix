import { Pool } from 'pg';

export interface PresetSeedRow {
  id: string;
  name: string;
  description: string;
  sign_mode: 'led' | 'petropolis';
  is_builtin: boolean;
  config_json: Record<string, unknown>;
}

export interface FontSeedRow {
  id: string;
  name: string;
  font_family: string;
  category: string;
  source_type: string;
  file_format: string;
  storage_url: string | null;
  is_active: boolean;
}

const DEFAULT_FONT_SEEDS: FontSeedRow[] = [
  { id: 'mobitec-6x6', name: 'Mobitec 6x6 (LED Compacta)', font_family: 'Silkscreen', category: 'led', source_type: 'google', file_format: 'google', storage_url: null, is_active: true },
  { id: 'mobitec-7x6', name: 'Mobitec 7x6 (LED Matricial)', font_family: 'VT323', category: 'led', source_type: 'google', file_format: 'google', storage_url: null, is_active: true },
  { id: 'dotgothic', name: 'DotGothic16 (LED 16px)', font_family: 'DotGothic16', category: 'led', source_type: 'google', file_format: 'google', storage_url: null, is_active: true },
  { id: 'anton', name: 'Anton (Condensada Pesada)', font_family: 'Anton', category: 'condensed', source_type: 'google', file_format: 'google', storage_url: null, is_active: true },
  { id: 'bebas', name: 'Bebas Neue (Letreiro Alto)', font_family: 'Bebas Neue', category: 'condensed', source_type: 'google', file_format: 'google', storage_url: null, is_active: true },
  { id: 'oswald', name: 'Oswald (Condensada Clássica)', font_family: 'Oswald', category: 'condensed', source_type: 'google', file_format: 'google', storage_url: null, is_active: true },
  { id: 'barlow', name: 'Barlow Condensed (Moderna)', font_family: 'Barlow Condensed', category: 'condensed', source_type: 'google', file_format: 'google', storage_url: null, is_active: true },
  { id: 'archivo', name: 'Archivo Black (Negrito Largo)', font_family: 'Archivo Black', category: 'bold', source_type: 'google', file_format: 'google', storage_url: null, is_active: true },
  { id: 'impact', name: 'Impact (Sistema)', font_family: 'Impact', category: 'bold', source_type: 'system', file_format: 'system', storage_url: null, is_active: true },
  { id: 'arial-black', name: 'Arial Black (Sistema)', font_family: 'Arial Black', category: 'bold', source_type: 'system', file_format: 'system', storage_url: null, is_active: true },
];

const DEFAULT_PRESET_SEEDS: PresetSeedRow[] = [
  {
    id: 'led-amber',
    name: 'LED Âmbar Clássico',
    description: 'Letreiro âmbar tradicional com número à esquerda e 2 linhas de destino.',
    sign_mode: 'led',
    is_builtin: true,
    config_json: {
      mode: 'led',
      itineraryLines: 2,
      exportBackground: 'black',
      led: {
        bgColor: '#000000',
        dotMatrix: false,
        dotPitch: 6,
        dotGap: 0.28,
        glowIntensity: 0,
        showSplitArea: true,
        splitRatio: 0.26,
        showDividerLine: false,
        dividerColor: '#262626',
      },
      colors: { lineNumber: '#FFB000', mainText: '#FFB000', subText: '#FFB000' },
    },
  },
  {
    id: 'led-white-mixed',
    name: 'LED Branco + Linha Âmbar',
    description: 'Padrão urbano moderno com número da linha âmbar e destino em LED branco de alta nitidez.',
    sign_mode: 'led',
    is_builtin: true,
    config_json: {
      mode: 'led',
      itineraryLines: 2,
      exportBackground: 'black',
      led: {
        bgColor: '#000000',
        dotMatrix: false,
        dotPitch: 6,
        dotGap: 0.24,
        glowIntensity: 0,
        showSplitArea: true,
        splitRatio: 0.25,
        showDividerLine: true,
        dividerColor: '#1E293B',
      },
      colors: { lineNumber: '#FFB000', mainText: '#FFFFFF', subText: '#E2E8F0' },
    },
  },
  {
    id: 'led-lateral',
    name: 'Letreiro Lateral / Auxiliar',
    description: 'Texto centralizado contínuo ideal para visores laterais (512×128 ou 1024×256).',
    sign_mode: 'led',
    is_builtin: true,
    config_json: {
      mode: 'led',
      itineraryLines: 2,
      exportBackground: 'black',
      led: {
        bgColor: '#000000',
        dotMatrix: false,
        dotPitch: 6,
        dotGap: 0.26,
        glowIntensity: 0,
        showSplitArea: false,
        splitRatio: 0.22,
        showDividerLine: false,
        dividerColor: '#262626',
      },
      colors: { lineNumber: '#FFB000', mainText: '#FFB000', subText: '#FFB000' },
    },
  },
  {
    id: 'petropolis-fixo',
    name: 'Padrão Petrópolis (Fixo)',
    description: 'Vista fixa em acrílico dividida com faixa azul da linha à esquerda e destino em duas faixas.',
    sign_mode: 'petropolis',
    is_builtin: true,
    config_json: {
      mode: 'petropolis',
      itineraryLines: 2,
      exportBackground: 'black',
      petropolis: {
        leftWidthRatio: 0.28,
        topRowRatio: 0.62,
        leftBgColor: '#0047AB',
        rightTopBgColor: '#FFFFFF',
        rightBottomBgColor: '#E2E8F0',
        dividerColor: '#0F172A',
        dividerWidth: 4,
        outerBorderColor: '#0F172A',
        outerBorderWidth: 6,
        autoContrastLine: true,
      },
      colors: { lineNumber: '#FFFFFF', mainText: '#0F172A', subText: '#1E293B' },
    },
  },
];

let pool: Pool | null = null;
let schemaInitialized = false;
let schemaPromise: Promise<void> | null = null;
let lastDbError: string | null = null;

function buildSanitizedConnectionString(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    // Avoid pg v8 sslmode=require strict verification conflict when using custom SSL options
    parsed.searchParams.delete('sslmode');
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function isDatabaseConfigured(): boolean {
  const raw = process.env.DATABASE_URL?.trim();
  return Boolean(raw && raw.length > 0);
}

export function getPool(): Pool | null {
  const rawUrl = process.env.DATABASE_URL?.trim();
  if (!rawUrl) {
    return null;
  }
  if (!pool) {
    const caCert = process.env.DATABASE_CA_CERT?.trim();
    pool = new Pool({
      connectionString: buildSanitizedConnectionString(rawUrl),
      ssl: caCert
        ? { ca: caCert, rejectUnauthorized: true }
        : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 6000,
    });
    pool.on('error', (err) => {
      lastDbError = err.message;
      schemaInitialized = false;
    });
  }
  return pool;
}

export async function ensureDatabaseSchema(): Promise<boolean> {
  const activePool = getPool();
  if (!activePool) {
    lastDbError = 'DATABASE_URL não configurada no servidor.';
    return false;
  }

  if (schemaInitialized) {
    return true;
  }

  if (!schemaPromise) {
    schemaPromise = (async () => {
      const client = await activePool.connect();
      try {
        await client.query(`
          CREATE TABLE IF NOT EXISTS painelfix_users (
            id TEXT PRIMARY KEY,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            is_admin BOOLEAN NOT NULL DEFAULT FALSE,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            subscription_status TEXT NOT NULL DEFAULT 'active',
            subscription_expires_at TIMESTAMPTZ,
            activation_key_id TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          CREATE TABLE IF NOT EXISTS painelfix_subscriptions (
            id TEXT PRIMARY KEY,
            user_id TEXT,
            email TEXT NOT NULL,
            full_name TEXT NOT NULL DEFAULT '',
            stripe_checkout_session_id TEXT NOT NULL UNIQUE,
            stripe_payment_intent_id TEXT,
            payment_method TEXT,
            status TEXT NOT NULL DEFAULT 'pending',
            access_expires_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          CREATE TABLE IF NOT EXISTS painelfix_webhook_events (
            event_id TEXT PRIMARY KEY,
            event_type TEXT NOT NULL,
            payload_json JSONB,
            processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          CREATE TABLE IF NOT EXISTS painelfix_activation_keys (
            id TEXT PRIMARY KEY,
            key_hash TEXT NOT NULL UNIQUE,
            key_hint TEXT NOT NULL DEFAULT '',
            plan_name TEXT NOT NULL DEFAULT 'Assinatura Mensal',
            duration_days INTEGER NOT NULL DEFAULT 30,
            max_uses INTEGER NOT NULL DEFAULT 1,
            uses_count INTEGER NOT NULL DEFAULT 0,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            expires_at TIMESTAMPTZ,
            created_by TEXT,
            redeemed_by_user_id TEXT,
            redeemed_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          CREATE TABLE IF NOT EXISTS painelfix_sessions (
            token_hash TEXT PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES painelfix_users(id) ON DELETE CASCADE,
            expires_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          CREATE TABLE IF NOT EXISTS painelfix_presets (
            id TEXT PRIMARY KEY,
            user_id TEXT,
            name TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            sign_mode TEXT NOT NULL DEFAULT 'led',
            config_json JSONB NOT NULL,
            is_builtin BOOLEAN NOT NULL DEFAULT FALSE,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          CREATE TABLE IF NOT EXISTS painelfix_fonts (
            id TEXT PRIMARY KEY,
            user_id TEXT,
            name TEXT NOT NULL,
            font_family TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'custom',
            source_type TEXT NOT NULL DEFAULT 'upload',
            file_format TEXT,
            storage_url TEXT,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          CREATE TABLE IF NOT EXISTS painelfix_signs (
            id TEXT PRIMARY KEY,
            user_id TEXT,
            title TEXT NOT NULL,
            line_number TEXT NOT NULL DEFAULT '',
            primary_destination TEXT NOT NULL DEFAULT '',
            secondary_route TEXT NOT NULL DEFAULT '',
            auxiliary_text TEXT NOT NULL DEFAULT '',
            sign_mode TEXT NOT NULL DEFAULT 'led',
            preset_id TEXT,
            canvas_width INTEGER NOT NULL,
            canvas_height INTEGER NOT NULL,
            transparent_bg BOOLEAN NOT NULL DEFAULT FALSE,
            state_json JSONB NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          CREATE TABLE IF NOT EXISTS painelfix_exports (
            id BIGSERIAL PRIMARY KEY,
            user_id TEXT,
            sign_id TEXT,
            output_filename TEXT NOT NULL,
            width INTEGER NOT NULL,
            height INTEGER NOT NULL,
            file_size_bytes INTEGER NOT NULL DEFAULT 0,
            metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          CREATE TABLE IF NOT EXISTS painelfix_revisions (
            id TEXT PRIMARY KEY,
            user_id TEXT,
            sign_id TEXT NOT NULL,
            label TEXT NOT NULL,
            file_name TEXT NOT NULL DEFAULT '',
            state_json JSONB NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );

          ALTER TABLE painelfix_users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;
          ALTER TABLE painelfix_users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
          ALTER TABLE painelfix_users ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'active';
          ALTER TABLE painelfix_users ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMPTZ;
          ALTER TABLE painelfix_users ADD COLUMN IF NOT EXISTS activation_key_id TEXT;
          ALTER TABLE painelfix_users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

          ALTER TABLE painelfix_subscriptions ADD COLUMN IF NOT EXISTS user_id TEXT;
          ALTER TABLE painelfix_subscriptions ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT '';
          ALTER TABLE painelfix_subscriptions ADD COLUMN IF NOT EXISTS full_name TEXT NOT NULL DEFAULT '';
          ALTER TABLE painelfix_subscriptions ADD COLUMN IF NOT EXISTS stripe_checkout_session_id TEXT;
          ALTER TABLE painelfix_subscriptions ADD COLUMN IF NOT EXISTS stripe_payment_intent_id TEXT;
          ALTER TABLE painelfix_subscriptions ADD COLUMN IF NOT EXISTS payment_method TEXT;
          ALTER TABLE painelfix_subscriptions ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending';
          ALTER TABLE painelfix_subscriptions ADD COLUMN IF NOT EXISTS access_expires_at TIMESTAMPTZ;
          ALTER TABLE painelfix_subscriptions ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
          ALTER TABLE painelfix_subscriptions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

          ALTER TABLE painelfix_webhook_events ADD COLUMN IF NOT EXISTS event_type TEXT NOT NULL DEFAULT '';
          ALTER TABLE painelfix_webhook_events ADD COLUMN IF NOT EXISTS payload_json JSONB;
          ALTER TABLE painelfix_webhook_events ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

          ALTER TABLE painelfix_activation_keys ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
          ALTER TABLE painelfix_exports ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
          ALTER TABLE painelfix_revisions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

          ALTER TABLE painelfix_presets ADD COLUMN IF NOT EXISTS user_id TEXT;
          ALTER TABLE painelfix_fonts ADD COLUMN IF NOT EXISTS user_id TEXT;
          ALTER TABLE painelfix_signs ADD COLUMN IF NOT EXISTS user_id TEXT;
          ALTER TABLE painelfix_exports ADD COLUMN IF NOT EXISTS user_id TEXT;
          ALTER TABLE painelfix_revisions ADD COLUMN IF NOT EXISTS user_id TEXT;

          CREATE INDEX IF NOT EXISTS idx_painelfix_subscriptions_email_lower ON painelfix_subscriptions(LOWER(email));
          CREATE UNIQUE INDEX IF NOT EXISTS idx_painelfix_subscriptions_session ON painelfix_subscriptions(stripe_checkout_session_id);
          CREATE INDEX IF NOT EXISTS idx_painelfix_subscriptions_status ON painelfix_subscriptions(status, access_expires_at);
          CREATE INDEX IF NOT EXISTS idx_painelfix_activation_keys_hash ON painelfix_activation_keys(key_hash);
          CREATE INDEX IF NOT EXISTS idx_painelfix_activation_keys_active ON painelfix_activation_keys(is_active, expires_at);
          CREATE INDEX IF NOT EXISTS idx_painelfix_presets_user ON painelfix_presets(user_id);
          CREATE INDEX IF NOT EXISTS idx_painelfix_fonts_user ON painelfix_fonts(user_id);
          CREATE INDEX IF NOT EXISTS idx_painelfix_signs_user ON painelfix_signs(user_id);
          CREATE INDEX IF NOT EXISTS idx_painelfix_exports_user ON painelfix_exports(user_id);
          CREATE INDEX IF NOT EXISTS idx_painelfix_revisions_user ON painelfix_revisions(user_id);
          CREATE INDEX IF NOT EXISTS idx_painelfix_sessions_expires ON painelfix_sessions(expires_at);

          DO $$
          BEGIN
            CREATE UNIQUE INDEX IF NOT EXISTS idx_painelfix_users_email_lower
              ON painelfix_users (LOWER(email));
            CREATE UNIQUE INDEX IF NOT EXISTS idx_painelfix_users_username_lower
              ON painelfix_users (LOWER(username));
          EXCEPTION WHEN unique_violation THEN
            NULL;
          END
          $$;
        `);

        for (const preset of DEFAULT_PRESET_SEEDS) {
          await client.query(
            `
              INSERT INTO painelfix_presets (id, name, description, sign_mode, config_json, is_builtin, is_active)
              VALUES ($1, $2, $3, $4, $5::jsonb, $6, TRUE)
              ON CONFLICT (id) DO NOTHING
            `,
            [
              preset.id,
              preset.name,
              preset.description,
              preset.sign_mode,
              JSON.stringify(preset.config_json),
              preset.is_builtin,
            ]
          );
        }

        for (const font of DEFAULT_FONT_SEEDS) {
          await client.query(
            `
              INSERT INTO painelfix_fonts (id, name, font_family, category, source_type, file_format, storage_url, is_active)
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
              ON CONFLICT (id) DO NOTHING
            `,
            [
              font.id,
              font.name,
              font.font_family,
              font.category,
              font.source_type,
              font.file_format,
              font.storage_url,
              font.is_active,
            ]
          );
        }

        schemaInitialized = true;
        lastDbError = null;
      } finally {
        client.release();
      }
    })().catch((err: unknown) => {
      schemaInitialized = false;
      lastDbError = err instanceof Error ? err.message : 'Falha ao conectar no Aiven PostgreSQL.';
      throw err;
    }).finally(() => {
      schemaPromise = null;
    });
  }

  try {
    await schemaPromise;
    return true;
  } catch {
    return false;
  }
}

export async function checkDatabaseHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  error: string | null;
}> {
  if (!isDatabaseConfigured()) {
    return {
      configured: false,
      connected: false,
      error: 'DATABASE_URL não configurada.',
    };
  }
  const activePool = getPool();
  if (!activePool) {
    return {
      configured: false,
      connected: false,
      error: 'Pool PostgreSQL indisponível.',
    };
  }
  try {
    const ready = await ensureDatabaseSchema();
    if (!ready) {
      return {
        configured: true,
        connected: false,
        error: lastDbError ?? 'Falha ao inicializar esquema no banco.',
      };
    }
    await activePool.query('SELECT 1');
    lastDbError = null;
    return {
      configured: true,
      connected: true,
      error: null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro de conexão com Aiven PostgreSQL.';
    lastDbError = msg;
    schemaInitialized = false;
    return {
      configured: true,
      connected: false,
      error: msg,
    };
  }
}
