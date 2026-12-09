import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Pool } from 'pg';
import {
  checkDatabaseHealth,
  ensureDatabaseSchema,
  getPool,
} from './server/db.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

interface AuthUserRecord {
  id: string;
  full_name: string;
  email: string;
  username: string;
  created_at?: string;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthUserRecord;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function asInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(hashHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+([A-Za-z0-9._-]+)$/i);
  return match ? match[1] : null;
}

async function createSessionForUser(pool: Pool, userId: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  await pool.query(
    `DELETE FROM painelfix_sessions WHERE expires_at < NOW()`
  ).catch(() => {});
  await pool.query(
    `
      INSERT INTO painelfix_sessions (token_hash, user_id, expires_at)
      VALUES ($1, $2, NOW() + INTERVAL '30 days')
    `,
    [tokenHash, userId]
  );
  return rawToken;
}

async function requireDb(_req: Request, res: Response) {
  const ready = await ensureDatabaseSchema();
  const pool = getPool();
  if (!ready || !pool) {
    res.status(503).json({
      error: 'Banco Aiven PostgreSQL indisponível no momento.',
      offline: true,
    });
    return null;
  }
  return pool;
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const pool = await requireDb(req, res);
  if (!pool) return;

  const rawToken = extractBearerToken(req);
  if (!rawToken) {
    res.status(401).json({ error: 'Autenticação necessária. Faça login.' });
    return;
  }

  const tokenHash = hashSessionToken(rawToken);
  try {
    const result = await pool.query(
      `
        SELECT u.id, u.full_name, u.email, u.username, u.created_at
        FROM painelfix_sessions s
        INNER JOIN painelfix_users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.expires_at > NOW()
        LIMIT 1
      `,
      [tokenHash]
    );
    if (result.rows.length === 0) {
      res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
      return;
    }
    req.authUser = result.rows[0] as AuthUserRecord;
    next();
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Erro ao validar sessão.',
    });
  }
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function isValidUsername(username: string): boolean {
  return /^[a-zA-Z0-9._-]{3,32}$/.test(username);
}

function createApiRouter(): express.Router {
  const router = express.Router();

  router.get('/health', async (_req: Request, res: Response) => {
    const status = await checkDatabaseHealth();
    res.json({
      ...status,
      mode: status.connected ? 'aiven' : 'offline',
      timestamp: new Date().toISOString(),
    });
  });

  // ---------------------------------------------------------------------------
  // 0. Authentication (painelfix_users & painelfix_sessions)
  // ---------------------------------------------------------------------------
  router.post('/auth/register', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;

    const body = req.body;
    if (!isPlainObject(body)) {
      res.status(400).json({ error: 'Dados de cadastro inválidos.' });
      return;
    }

    const fullName = asString(body.full_name).trim();
    const email = asString(body.email).trim().toLowerCase();
    const username = asString(body.username).trim().toLowerCase();
    const password = asString(body.password);

    if (fullName.length < 2 || fullName.length > 120) {
      res.status(400).json({ error: 'Informe seu nome completo (mínimo 2 caracteres).' });
      return;
    }
    if (!isValidEmail(email) || email.length > 160) {
      res.status(400).json({ error: 'Informe um e-mail válido.' });
      return;
    }
    if (!isValidUsername(username)) {
      res.status(400).json({
        error: 'O usuário deve ter de 3 a 32 caracteres (letras, números, ".", "_" ou "-").',
      });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'A senha deve ter entre 6 e 128 caracteres.' });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const existingEmail = await client.query(
        `SELECT id FROM painelfix_users WHERE LOWER(email) = $1 LIMIT 1`,
        [email]
      );
      if (existingEmail.rows.length > 0) {
        await client.query('ROLLBACK');
        res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
        return;
      }

      const existingUsername = await client.query(
        `SELECT id FROM painelfix_users WHERE LOWER(username) = $1 LIMIT 1`,
        [username]
      );
      if (existingUsername.rows.length > 0) {
        await client.query('ROLLBACK');
        res.status(409).json({ error: 'Este nome de usuário já está em uso.' });
        return;
      }

      const countRes = await client.query(`SELECT COUNT(*)::int AS total FROM painelfix_users`);
      const isFirstUser = Number(countRes.rows[0]?.total ?? 0) === 0;

      const userId = `usr-${crypto.randomUUID()}`;
      const passwordHash = hashPassword(password);

      const inserted = await client.query(
        `
          INSERT INTO painelfix_users (id, full_name, email, username, password_hash)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING id, full_name, email, username, created_at
        `,
        [userId, fullName, email, username, passwordHash]
      );

      // If this is the first user account created, adopt legacy pre-auth records
      if (isFirstUser) {
        await client.query(
          `UPDATE painelfix_signs SET user_id = $1 WHERE user_id IS NULL`,
          [userId]
        );
        await client.query(
          `UPDATE painelfix_exports SET user_id = $1 WHERE user_id IS NULL`,
          [userId]
        );
        await client.query(
          `UPDATE painelfix_revisions SET user_id = $1 WHERE user_id IS NULL`,
          [userId]
        );
        await client.query(
          `UPDATE painelfix_presets SET user_id = $1 WHERE user_id IS NULL AND is_builtin = FALSE`,
          [userId]
        );
        await client.query(
          `UPDATE painelfix_fonts SET user_id = $1 WHERE user_id IS NULL AND (source_type = 'upload' OR category = 'custom')`,
          [userId]
        );
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashSessionToken(rawToken);
      await client.query(
        `
          INSERT INTO painelfix_sessions (token_hash, user_id, expires_at)
          VALUES ($1, $2, NOW() + INTERVAL '30 days')
        `,
        [tokenHash, userId]
      );

      await client.query('COMMIT');
      res.status(201).json({
        token: rawToken,
        user: inserted.rows[0],
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao criar conta.',
      });
    } finally {
      client.release();
    }
  });

  router.post('/auth/login', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;

    const body = req.body;
    if (!isPlainObject(body)) {
      res.status(400).json({ error: 'Dados de login inválidos.' });
      return;
    }

    const identifier = asString(body.identifier).trim().toLowerCase();
    const password = asString(body.password);

    if (!identifier || !password) {
      res.status(400).json({ error: 'Informe e-mail ou usuário e sua senha.' });
      return;
    }

    try {
      const result = await pool.query(
        `
          SELECT id, full_name, email, username, password_hash, created_at
          FROM painelfix_users
          WHERE LOWER(email) = $1 OR LOWER(username) = $1
          LIMIT 1
        `,
        [identifier]
      );

      if (result.rows.length === 0) {
        res.status(401).json({ error: 'E-mail/usuário ou senha incorretos.' });
        return;
      }

      const userRow = result.rows[0];
      if (!verifyPassword(password, String(userRow.password_hash ?? ''))) {
        res.status(401).json({ error: 'E-mail/usuário ou senha incorretos.' });
        return;
      }

      const rawToken = await createSessionForUser(pool, userRow.id);
      res.json({
        token: rawToken,
        user: {
          id: userRow.id,
          full_name: userRow.full_name,
          email: userRow.email,
          username: userRow.username,
          created_at: userRow.created_at,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao autenticar.',
      });
    }
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });

  router.post('/auth/logout', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;

    const rawToken = extractBearerToken(req);
    if (rawToken) {
      const tokenHash = hashSessionToken(rawToken);
      await pool
        .query(`DELETE FROM painelfix_sessions WHERE token_hash = $1`, [tokenHash])
        .catch(() => {});
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // 1. painelfix_presets (Auth Required)
  // ---------------------------------------------------------------------------
  router.get('/presets', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;
    try {
      const result = await pool.query(
        `
          SELECT id, name, description, sign_mode, config_json, is_builtin, is_active, created_at, updated_at
          FROM painelfix_presets
          WHERE is_active = TRUE AND (is_builtin = TRUE OR user_id = $1)
          ORDER BY is_builtin DESC, created_at ASC, name ASC
        `,
        [req.authUser.id]
      );
      res.json({ presets: result.rows });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao listar presets.',
      });
    }
  });

  router.post('/presets', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;

    const body = req.body;
    if (!isPlainObject(body)) {
      res.status(400).json({ error: 'Payload inválido.' });
      return;
    }

    const name = asString(body.name).trim();
    if (!name) {
      res.status(400).json({ error: 'Nome do preset é obrigatório.' });
      return;
    }

    const id =
      asNullableString(body.id) ??
      `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const description = asString(body.description, '').trim();
    const signMode = body.sign_mode === 'petropolis' ? 'petropolis' : 'led';
    const configJson = isPlainObject(body.config_json) ? body.config_json : {};

    try {
      const existing = await pool.query(
        `SELECT user_id, is_builtin FROM painelfix_presets WHERE id = $1 LIMIT 1`,
        [id]
      );
      if (
        existing.rows.length > 0 &&
        (existing.rows[0].is_builtin || existing.rows[0].user_id !== req.authUser.id)
      ) {
        res.status(403).json({ error: 'Sem permissão para alterar este preset.' });
        return;
      }

      const result = await pool.query(
        `
          INSERT INTO painelfix_presets (id, user_id, name, description, sign_mode, config_json, is_builtin, is_active, updated_at)
          VALUES ($1, $2, $3, $4, $5, $6::jsonb, FALSE, TRUE, NOW())
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            description = EXCLUDED.description,
            sign_mode = EXCLUDED.sign_mode,
            config_json = EXCLUDED.config_json,
            is_active = TRUE,
            updated_at = NOW()
          WHERE painelfix_presets.user_id = EXCLUDED.user_id AND painelfix_presets.is_builtin = FALSE
          RETURNING id, name, description, sign_mode, config_json, is_builtin, is_active, created_at, updated_at
        `,
        [id, req.authUser.id, name, description, signMode, JSON.stringify(configJson)]
      );
      res.status(201).json({ preset: result.rows[0] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao salvar preset.',
      });
    }
  });

  const handleUpdatePreset = async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;

    const id = asString(req.params.id).trim();
    const body = req.body;
    if (!id || !isPlainObject(body)) {
      res.status(400).json({ error: 'Dados inválidos para atualizar preset.' });
      return;
    }

    const name = asString(body.name).trim();
    if (!name) {
      res.status(400).json({ error: 'Nome do preset é obrigatório.' });
      return;
    }
    const description = asString(body.description, '').trim();
    const signMode = body.sign_mode === 'petropolis' ? 'petropolis' : 'led';
    const configJson = isPlainObject(body.config_json) ? body.config_json : {};

    try {
      const existing = await pool.query(
        `SELECT user_id, is_builtin FROM painelfix_presets WHERE id = $1 LIMIT 1`,
        [id]
      );
      if (
        existing.rows.length > 0 &&
        (existing.rows[0].is_builtin || existing.rows[0].user_id !== req.authUser.id)
      ) {
        res.status(403).json({ error: 'Sem permissão para alterar este preset.' });
        return;
      }

      const result = await pool.query(
        `
          INSERT INTO painelfix_presets (id, user_id, name, description, sign_mode, config_json, is_builtin, is_active, updated_at)
          VALUES ($1, $2, $3, $4, $5, $6::jsonb, FALSE, TRUE, NOW())
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            description = EXCLUDED.description,
            sign_mode = EXCLUDED.sign_mode,
            config_json = EXCLUDED.config_json,
            updated_at = NOW()
          WHERE painelfix_presets.user_id = EXCLUDED.user_id AND painelfix_presets.is_builtin = FALSE
          RETURNING id, name, description, sign_mode, config_json, is_builtin, is_active, created_at, updated_at
        `,
        [id, req.authUser.id, name, description, signMode, JSON.stringify(configJson)]
      );
      res.json({ preset: result.rows[0] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao atualizar preset.',
      });
    }
  };

  router.put('/presets/:id', requireAuth, handleUpdatePreset);
  router.patch('/presets/:id', requireAuth, handleUpdatePreset);

  router.delete('/presets/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;

    const id = asString(req.params.id).trim();
    if (!id) {
      res.status(400).json({ error: 'ID do preset inválido.' });
      return;
    }
    try {
      await pool.query(
        `DELETE FROM painelfix_presets WHERE id = $1 AND user_id = $2 AND is_builtin = FALSE`,
        [id, req.authUser.id]
      );
      res.json({ ok: true, id });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao excluir preset.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 2. painelfix_fonts (Auth Required)
  // ---------------------------------------------------------------------------
  router.get('/fonts', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;
    try {
      const result = await pool.query(
        `
          SELECT id, name, font_family, category, source_type, file_format, storage_url, is_active, created_at, updated_at
          FROM painelfix_fonts
          WHERE is_active = TRUE
            AND (
              (source_type <> 'upload' AND category <> 'custom')
              OR user_id = $1
            )
          ORDER BY CASE WHEN source_type = 'upload' THEN 0 ELSE 1 END, created_at DESC, name ASC
        `,
        [req.authUser.id]
      );
      res.json({ fonts: result.rows });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao listar fontes.',
      });
    }
  });

  router.post('/fonts', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;

    const body = req.body;
    if (!isPlainObject(body)) {
      res.status(400).json({ error: 'Payload inválido.' });
      return;
    }

    const name = asString(body.name).trim();
    const fontFamily = asString(body.font_family).trim();
    if (!name || !fontFamily) {
      res.status(400).json({ error: 'Nome e font_family são obrigatórios.' });
      return;
    }

    const id =
      asNullableString(body.id) ??
      `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const category = asString(body.category, 'custom').trim() || 'custom';
    const sourceType = asString(body.source_type, 'upload').trim() || 'upload';
    const fileFormat = asNullableString(body.file_format);
    const storageUrl = asNullableString(body.storage_url);
    const isActive = body.is_active !== false;

    try {
      const existing = await pool.query(
        `SELECT user_id FROM painelfix_fonts WHERE id = $1 LIMIT 1`,
        [id]
      );
      if (existing.rows.length > 0 && existing.rows[0].user_id !== req.authUser.id) {
        res.status(403).json({ error: 'Sem permissão para alterar esta fonte.' });
        return;
      }

      const result = await pool.query(
        `
          INSERT INTO painelfix_fonts (id, user_id, name, font_family, category, source_type, file_format, storage_url, is_active, updated_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            font_family = EXCLUDED.font_family,
            category = EXCLUDED.category,
            source_type = EXCLUDED.source_type,
            file_format = EXCLUDED.file_format,
            storage_url = COALESCE(EXCLUDED.storage_url, painelfix_fonts.storage_url),
            is_active = EXCLUDED.is_active,
            updated_at = NOW()
          WHERE painelfix_fonts.user_id = EXCLUDED.user_id
          RETURNING id, name, font_family, category, source_type, file_format, storage_url, is_active, created_at, updated_at
        `,
        [id, req.authUser.id, name, fontFamily, category, sourceType, fileFormat, storageUrl, isActive]
      );
      res.status(201).json({ font: result.rows[0] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao salvar fonte.',
      });
    }
  });

  router.delete('/fonts/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;

    const id = asString(req.params.id).trim();
    if (!id) {
      res.status(400).json({ error: 'ID da fonte inválido.' });
      return;
    }
    try {
      await pool.query(
        `UPDATE painelfix_fonts SET is_active = FALSE, updated_at = NOW() WHERE id = $1 AND user_id = $2 AND source_type = 'upload'`,
        [id, req.authUser.id]
      );
      res.json({ ok: true, id });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao remover fonte.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 3. painelfix_signs (Full CRUD, Auth Required & Scoped by user_id)
  // ---------------------------------------------------------------------------
  router.get('/signs', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;
    try {
      const result = await pool.query(
        `
          SELECT id, title, line_number, primary_destination, secondary_route, auxiliary_text,
                 sign_mode, preset_id, canvas_width, canvas_height, transparent_bg,
                 state_json, created_at, updated_at
          FROM painelfix_signs
          WHERE user_id = $1
          ORDER BY updated_at DESC, created_at DESC
        `,
        [req.authUser.id]
      );
      res.json({ signs: result.rows });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao listar letreiros.',
      });
    }
  });

  router.get('/signs/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;
    const id = asString(req.params.id).trim();
    if (!id) {
      res.status(400).json({ error: 'ID do letreiro inválido.' });
      return;
    }
    try {
      const result = await pool.query(
        `
          SELECT id, title, line_number, primary_destination, secondary_route, auxiliary_text,
                 sign_mode, preset_id, canvas_width, canvas_height, transparent_bg,
                 state_json, created_at, updated_at
          FROM painelfix_signs
          WHERE id = $1 AND user_id = $2
        `,
        [id, req.authUser.id]
      );
      if (result.rows.length === 0) {
        res.status(404).json({ error: 'Letreiro não encontrado.' });
        return;
      }
      res.json({ sign: result.rows[0] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao carregar letreiro.',
      });
    }
  });

  const upsertSign = async (
    req: AuthenticatedRequest,
    res: Response,
    forcedId?: string
  ) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;

    const body = req.body;
    if (!isPlainObject(body)) {
      res.status(400).json({ error: 'Payload inválido.' });
      return;
    }

    const id =
      forcedId ??
      asNullableString(body.id) ??
      `sign-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const title = asString(body.title, 'letreiro').trim() || 'letreiro';
    const lineNumber = asString(body.line_number, '');
    const primaryDestination = asString(body.primary_destination, '');
    const secondaryRoute = asString(body.secondary_route, '');
    const auxiliaryText = asString(body.auxiliary_text, '');
    const signMode = body.sign_mode === 'petropolis' ? 'petropolis' : 'led';
    const presetId = asNullableString(body.preset_id);
    const canvasWidth = asInt(body.canvas_width, 1024, 64, 8192);
    const canvasHeight = asInt(body.canvas_height, 512, 32, 2048);
    const transparentBg = Boolean(body.transparent_bg);
    const stateJson = isPlainObject(body.state_json) ? body.state_json : {};

    try {
      const existing = await pool.query(
        `SELECT user_id FROM painelfix_signs WHERE id = $1 LIMIT 1`,
        [id]
      );
      if (existing.rows.length > 0 && existing.rows[0].user_id !== req.authUser.id) {
        res.status(403).json({ error: 'Sem permissão para alterar este letreiro.' });
        return;
      }

      const result = await pool.query(
        `
          INSERT INTO painelfix_signs (
            id, user_id, title, line_number, primary_destination, secondary_route, auxiliary_text,
            sign_mode, preset_id, canvas_width, canvas_height, transparent_bg, state_json, updated_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, NOW())
          ON CONFLICT (id) DO UPDATE SET
            title = EXCLUDED.title,
            line_number = EXCLUDED.line_number,
            primary_destination = EXCLUDED.primary_destination,
            secondary_route = EXCLUDED.secondary_route,
            auxiliary_text = EXCLUDED.auxiliary_text,
            sign_mode = EXCLUDED.sign_mode,
            preset_id = EXCLUDED.preset_id,
            canvas_width = EXCLUDED.canvas_width,
            canvas_height = EXCLUDED.canvas_height,
            transparent_bg = EXCLUDED.transparent_bg,
            state_json = EXCLUDED.state_json,
            updated_at = NOW()
          WHERE painelfix_signs.user_id = EXCLUDED.user_id
          RETURNING id, title, line_number, primary_destination, secondary_route, auxiliary_text,
                    sign_mode, preset_id, canvas_width, canvas_height, transparent_bg,
                    state_json, created_at, updated_at
        `,
        [
          id,
          req.authUser.id,
          title,
          lineNumber,
          primaryDestination,
          secondaryRoute,
          auxiliaryText,
          signMode,
          presetId,
          canvasWidth,
          canvasHeight,
          transparentBg,
          JSON.stringify(stateJson),
        ]
      );
      res.status(forcedId ? 200 : 201).json({ sign: result.rows[0] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao salvar letreiro.',
      });
    }
  };

  router.post('/signs', requireAuth, (req, res) => upsertSign(req, res));
  router.put('/signs/:id', requireAuth, (req, res) => {
    const id = asString(req.params.id).trim();
    if (!id) {
      res.status(400).json({ error: 'ID do letreiro inválido.' });
      return;
    }
    return upsertSign(req, res, id);
  });

  router.patch('/signs/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;

    const id = asString(req.params.id).trim();
    const body = req.body;
    if (!id || !isPlainObject(body)) {
      res.status(400).json({ error: 'Payload inválido.' });
      return;
    }

    try {
      const existing = await pool.query(
        `SELECT * FROM painelfix_signs WHERE id = $1`,
        [id]
      );
      if (existing.rows.length === 0) {
        return upsertSign(req, res, id);
      }

      const row = existing.rows[0];
      if (row.user_id !== req.authUser.id) {
        res.status(403).json({ error: 'Sem permissão para alterar este letreiro.' });
        return;
      }

      const title =
        body.title !== undefined ? asString(body.title, row.title) : row.title;
      const lineNumber =
        body.line_number !== undefined
          ? asString(body.line_number, row.line_number)
          : row.line_number;
      const primaryDestination =
        body.primary_destination !== undefined
          ? asString(body.primary_destination, row.primary_destination)
          : row.primary_destination;
      const secondaryRoute =
        body.secondary_route !== undefined
          ? asString(body.secondary_route, row.secondary_route)
          : row.secondary_route;
      const auxiliaryText =
        body.auxiliary_text !== undefined
          ? asString(body.auxiliary_text, row.auxiliary_text)
          : row.auxiliary_text;
      const signMode =
        body.sign_mode !== undefined
          ? body.sign_mode === 'petropolis'
            ? 'petropolis'
            : 'led'
          : row.sign_mode;
      const presetId =
        body.preset_id !== undefined ? asNullableString(body.preset_id) : row.preset_id;
      const canvasWidth =
        body.canvas_width !== undefined
          ? asInt(body.canvas_width, row.canvas_width, 64, 8192)
          : row.canvas_width;
      const canvasHeight =
        body.canvas_height !== undefined
          ? asInt(body.canvas_height, row.canvas_height, 32, 2048)
          : row.canvas_height;
      const transparentBg =
        body.transparent_bg !== undefined
          ? Boolean(body.transparent_bg)
          : row.transparent_bg;
      const stateJson = isPlainObject(body.state_json)
        ? body.state_json
        : row.state_json;

      const updated = await pool.query(
        `
          UPDATE painelfix_signs SET
            title = $3,
            line_number = $4,
            primary_destination = $5,
            secondary_route = $6,
            auxiliary_text = $7,
            sign_mode = $8,
            preset_id = $9,
            canvas_width = $10,
            canvas_height = $11,
            transparent_bg = $12,
            state_json = $13::jsonb,
            updated_at = NOW()
          WHERE id = $1 AND user_id = $2
          RETURNING id, title, line_number, primary_destination, secondary_route, auxiliary_text,
                    sign_mode, preset_id, canvas_width, canvas_height, transparent_bg,
                    state_json, created_at, updated_at
        `,
        [
          id,
          req.authUser.id,
          title,
          lineNumber,
          primaryDestination,
          secondaryRoute,
          auxiliaryText,
          signMode,
          presetId,
          canvasWidth,
          canvasHeight,
          transparentBg,
          JSON.stringify(stateJson),
        ]
      );
      res.json({ sign: updated.rows[0] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao atualizar letreiro.',
      });
    }
  });

  router.delete('/signs/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;
    const id = asString(req.params.id).trim();
    if (!id) {
      res.status(400).json({ error: 'ID do letreiro inválido.' });
      return;
    }
    try {
      await pool.query(
        `DELETE FROM painelfix_signs WHERE id = $1 AND user_id = $2`,
        [id, req.authUser.id]
      );
      res.json({ ok: true, id });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao excluir letreiro.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 4. painelfix_exports (Auth Required)
  // ---------------------------------------------------------------------------
  router.get('/exports', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;
    try {
      const result = await pool.query(
        `
          SELECT id, sign_id, output_filename, width, height, file_size_bytes, metadata_json, created_at
          FROM painelfix_exports
          WHERE user_id = $1
          ORDER BY created_at DESC, id DESC
          LIMIT 50
        `,
        [req.authUser.id]
      );
      res.json({ exports: result.rows });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao listar exportações.',
      });
    }
  });

  router.post('/exports', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;

    const body = req.body;
    if (!isPlainObject(body)) {
      res.status(400).json({ error: 'Payload inválido.' });
      return;
    }

    const outputFilename = asString(body.output_filename).trim();
    if (!outputFilename) {
      res.status(400).json({ error: 'output_filename é obrigatório.' });
      return;
    }

    const signId = asNullableString(body.sign_id);
    const width = asInt(body.width, 1024, 1, 16384);
    const height = asInt(body.height, 512, 1, 16384);
    const fileSizeBytes = asInt(body.file_size_bytes, 0, 0, 500_000_000);
    const metadataJson = isPlainObject(body.metadata_json) ? body.metadata_json : {};

    try {
      const result = await pool.query(
        `
          INSERT INTO painelfix_exports (user_id, sign_id, output_filename, width, height, file_size_bytes, metadata_json)
          VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
          RETURNING id, sign_id, output_filename, width, height, file_size_bytes, metadata_json, created_at
        `,
        [
          req.authUser.id,
          signId,
          outputFilename,
          width,
          height,
          fileSizeBytes,
          JSON.stringify(metadataJson),
        ]
      );
      res.status(201).json({ exportRecord: result.rows[0] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao registrar exportação.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 4b. painelfix_revisions (Unlimited Saved Edits, Auth Required)
  // ---------------------------------------------------------------------------
  router.get('/revisions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;
    const signIdFilter = asNullableString(req.query.sign_id);
    try {
      const result = signIdFilter
        ? await pool.query(
            `
              SELECT id, sign_id, label, file_name, state_json, created_at
              FROM painelfix_revisions
              WHERE user_id = $1 AND sign_id = $2
              ORDER BY created_at DESC
            `,
            [req.authUser.id, signIdFilter]
          )
        : await pool.query(
            `
              SELECT id, sign_id, label, file_name, state_json, created_at
              FROM painelfix_revisions
              WHERE user_id = $1
              ORDER BY created_at DESC
            `,
            [req.authUser.id]
          );
      res.json({ revisions: result.rows });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao listar edições salvas.',
      });
    }
  });

  router.post('/revisions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;

    const body = req.body;
    if (!isPlainObject(body)) {
      res.status(400).json({ error: 'Payload inválido.' });
      return;
    }

    const signId = asNullableString(body.sign_id);
    const label = asString(body.label).trim();
    if (!signId || !label || !isPlainObject(body.state_json)) {
      res.status(400).json({ error: 'sign_id, label e state_json são obrigatórios.' });
      return;
    }

    const id =
      asNullableString(body.id) ??
      `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const fileName = asString(body.file_name, '').trim();

    try {
      const existing = await pool.query(
        `SELECT user_id FROM painelfix_revisions WHERE id = $1 LIMIT 1`,
        [id]
      );
      if (existing.rows.length > 0 && existing.rows[0].user_id !== req.authUser.id) {
        res.status(403).json({ error: 'Sem permissão para alterar esta edição.' });
        return;
      }

      const result = await pool.query(
        `
          INSERT INTO painelfix_revisions (id, user_id, sign_id, label, file_name, state_json)
          VALUES ($1, $2, $3, $4, $5, $6::jsonb)
          ON CONFLICT (id) DO UPDATE SET
            label = EXCLUDED.label,
            file_name = EXCLUDED.file_name,
            state_json = EXCLUDED.state_json
          WHERE painelfix_revisions.user_id = EXCLUDED.user_id
          RETURNING id, sign_id, label, file_name, state_json, created_at
        `,
        [id, req.authUser.id, signId, label, fileName, JSON.stringify(body.state_json)]
      );
      res.status(201).json({ revision: result.rows[0] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao salvar edição.',
      });
    }
  });

  router.delete('/revisions/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;
    const id = asString(req.params.id).trim();
    if (!id) {
      res.status(400).json({ error: 'ID da edição inválido.' });
      return;
    }
    try {
      await pool.query(
        `DELETE FROM painelfix_revisions WHERE id = $1 AND user_id = $2`,
        [id, req.authUser.id]
      );
      res.json({ ok: true, id });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao excluir edição salva.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 5. Full Sync Endpoint (local <-> Aiven reconciliation, Auth Required)
  // ---------------------------------------------------------------------------
  router.post('/sync', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool || !req.authUser) return;

    const userId = req.authUser.id;
    const body = isPlainObject(req.body) ? req.body : {};
    const signs = Array.isArray(body.signs) ? body.signs : [];
    const deletedSignIds = Array.isArray(body.deletedSignIds)
      ? body.deletedSignIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];
    const presets = Array.isArray(body.presets) ? body.presets : [];
    const fonts = Array.isArray(body.fonts) ? body.fonts : [];
    const pendingExports = Array.isArray(body.pendingExports) ? body.pendingExports : [];
    const revisions = Array.isArray(body.revisions) ? body.revisions : [];
    const deletedRevisionIds = Array.isArray(body.deletedRevisionIds)
      ? body.deletedRevisionIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      for (const delId of deletedSignIds) {
        await client.query(
          `DELETE FROM painelfix_signs WHERE id = $1 AND user_id = $2`,
          [delId, userId]
        );
      }

      for (const s of signs) {
        if (!isPlainObject(s)) continue;
        const rawId = asNullableString(s.id);
        if (!rawId) continue;

        const ownerCheck = await client.query(
          `SELECT user_id FROM painelfix_signs WHERE id = $1 LIMIT 1`,
          [rawId]
        );
        const id =
          ownerCheck.rows.length > 0 && ownerCheck.rows[0].user_id !== userId
            ? `${rawId}-${userId.slice(4, 10)}`
            : rawId;

        await client.query(
          `
            INSERT INTO painelfix_signs (
              id, user_id, title, line_number, primary_destination, secondary_route, auxiliary_text,
              sign_mode, preset_id, canvas_width, canvas_height, transparent_bg, state_json, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, NOW())
            ON CONFLICT (id) DO UPDATE SET
              title = EXCLUDED.title,
              line_number = EXCLUDED.line_number,
              primary_destination = EXCLUDED.primary_destination,
              secondary_route = EXCLUDED.secondary_route,
              auxiliary_text = EXCLUDED.auxiliary_text,
              sign_mode = EXCLUDED.sign_mode,
              preset_id = EXCLUDED.preset_id,
              canvas_width = EXCLUDED.canvas_width,
              canvas_height = EXCLUDED.canvas_height,
              transparent_bg = EXCLUDED.transparent_bg,
              state_json = EXCLUDED.state_json,
              updated_at = NOW()
            WHERE painelfix_signs.user_id = EXCLUDED.user_id
          `,
          [
            id,
            userId,
            asString(s.title, 'letreiro').trim() || 'letreiro',
            asString(s.line_number, ''),
            asString(s.primary_destination, ''),
            asString(s.secondary_route, ''),
            asString(s.auxiliary_text, ''),
            s.sign_mode === 'petropolis' ? 'petropolis' : 'led',
            asNullableString(s.preset_id),
            asInt(s.canvas_width, 1024, 64, 8192),
            asInt(s.canvas_height, 512, 32, 2048),
            Boolean(s.transparent_bg),
            JSON.stringify(isPlainObject(s.state_json) ? s.state_json : {}),
          ]
        );
      }

      for (const p of presets) {
        if (!isPlainObject(p)) continue;
        const rawId = asNullableString(p.id);
        const name = asString(p.name).trim();
        if (!rawId || !name) continue;

        const ownerCheck = await client.query(
          `SELECT user_id, is_builtin FROM painelfix_presets WHERE id = $1 LIMIT 1`,
          [rawId]
        );
        if (
          ownerCheck.rows.length > 0 &&
          (ownerCheck.rows[0].is_builtin || ownerCheck.rows[0].user_id !== userId)
        ) {
          continue;
        }

        await client.query(
          `
            INSERT INTO painelfix_presets (id, user_id, name, description, sign_mode, config_json, is_builtin, is_active, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6::jsonb, FALSE, TRUE, NOW())
            ON CONFLICT (id) DO UPDATE SET
              name = EXCLUDED.name,
              description = EXCLUDED.description,
              sign_mode = EXCLUDED.sign_mode,
              config_json = EXCLUDED.config_json,
              updated_at = NOW()
            WHERE painelfix_presets.user_id = EXCLUDED.user_id AND painelfix_presets.is_builtin = FALSE
          `,
          [
            rawId,
            userId,
            name,
            asString(p.description, ''),
            p.sign_mode === 'petropolis' ? 'petropolis' : 'led',
            JSON.stringify(isPlainObject(p.config_json) ? p.config_json : {}),
          ]
        );
      }

      for (const f of fonts) {
        if (!isPlainObject(f)) continue;
        const rawId = asNullableString(f.id);
        const name = asString(f.name).trim();
        const fontFamily = asString(f.font_family).trim();
        if (!rawId || !name || !fontFamily) continue;

        const ownerCheck = await client.query(
          `SELECT user_id FROM painelfix_fonts WHERE id = $1 LIMIT 1`,
          [rawId]
        );
        if (ownerCheck.rows.length > 0 && ownerCheck.rows[0].user_id !== userId) {
          continue;
        }

        await client.query(
          `
            INSERT INTO painelfix_fonts (id, user_id, name, font_family, category, source_type, file_format, storage_url, is_active, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
            ON CONFLICT (id) DO UPDATE SET
              name = EXCLUDED.name,
              font_family = EXCLUDED.font_family,
              category = EXCLUDED.category,
              source_type = EXCLUDED.source_type,
              file_format = EXCLUDED.file_format,
              storage_url = COALESCE(EXCLUDED.storage_url, painelfix_fonts.storage_url),
              is_active = EXCLUDED.is_active,
              updated_at = NOW()
            WHERE painelfix_fonts.user_id = EXCLUDED.user_id
          `,
          [
            rawId,
            userId,
            name,
            fontFamily,
            asString(f.category, 'custom'),
            asString(f.source_type, 'upload'),
            asNullableString(f.file_format),
            asNullableString(f.storage_url),
            f.is_active !== false,
          ]
        );
      }

      for (const ex of pendingExports) {
        if (!isPlainObject(ex)) continue;
        const outputFilename = asString(ex.output_filename).trim();
        if (!outputFilename) continue;
        await client.query(
          `
            INSERT INTO painelfix_exports (user_id, sign_id, output_filename, width, height, file_size_bytes, metadata_json)
            VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
          `,
          [
            userId,
            asNullableString(ex.sign_id),
            outputFilename,
            asInt(ex.width, 1024, 1, 16384),
            asInt(ex.height, 512, 1, 16384),
            asInt(ex.file_size_bytes, 0, 0, 500_000_000),
            JSON.stringify(isPlainObject(ex.metadata_json) ? ex.metadata_json : {}),
          ]
        );
      }

      for (const delRevId of deletedRevisionIds) {
        await client.query(
          `DELETE FROM painelfix_revisions WHERE id = $1 AND user_id = $2`,
          [delRevId, userId]
        );
      }

      for (const rev of revisions) {
        if (!isPlainObject(rev)) continue;
        const revId = asNullableString(rev.id);
        const revSignId = asNullableString(rev.sign_id);
        const revLabel = asString(rev.label).trim();
        if (!revId || !revSignId || !revLabel || !isPlainObject(rev.state_json)) continue;

        const ownerCheck = await client.query(
          `SELECT user_id FROM painelfix_revisions WHERE id = $1 LIMIT 1`,
          [revId]
        );
        if (ownerCheck.rows.length > 0 && ownerCheck.rows[0].user_id !== userId) {
          continue;
        }

        await client.query(
          `
            INSERT INTO painelfix_revisions (id, user_id, sign_id, label, file_name, state_json)
            VALUES ($1, $2, $3, $4, $5, $6::jsonb)
            ON CONFLICT (id) DO UPDATE SET
              label = EXCLUDED.label,
              file_name = EXCLUDED.file_name,
              state_json = EXCLUDED.state_json
            WHERE painelfix_revisions.user_id = EXCLUDED.user_id
          `,
          [
            revId,
            userId,
            revSignId,
            revLabel,
            asString(rev.file_name, '').trim(),
            JSON.stringify(rev.state_json),
          ]
        );
      }

      await client.query('COMMIT');

      const [presetsRes, fontsRes, signsRes, exportsRes, revisionsRes] = await Promise.all([
        pool.query(
          `
            SELECT id, name, description, sign_mode, config_json, is_builtin, is_active, created_at, updated_at
            FROM painelfix_presets
            WHERE is_active = TRUE AND (is_builtin = TRUE OR user_id = $1)
            ORDER BY is_builtin DESC, created_at ASC, name ASC
          `,
          [userId]
        ),
        pool.query(
          `
            SELECT id, name, font_family, category, source_type, file_format, storage_url, is_active, created_at, updated_at
            FROM painelfix_fonts
            WHERE is_active = TRUE
              AND ((source_type <> 'upload' AND category <> 'custom') OR user_id = $1)
            ORDER BY CASE WHEN source_type = 'upload' THEN 0 ELSE 1 END, created_at DESC, name ASC
          `,
          [userId]
        ),
        pool.query(
          `
            SELECT id, title, line_number, primary_destination, secondary_route, auxiliary_text,
                   sign_mode, preset_id, canvas_width, canvas_height, transparent_bg,
                   state_json, created_at, updated_at
            FROM painelfix_signs
            WHERE user_id = $1
            ORDER BY updated_at DESC, created_at DESC
          `,
          [userId]
        ),
        pool.query(
          `
            SELECT id, sign_id, output_filename, width, height, file_size_bytes, metadata_json, created_at
            FROM painelfix_exports
            WHERE user_id = $1
            ORDER BY created_at DESC, id DESC
            LIMIT 50
          `,
          [userId]
        ),
        pool.query(
          `
            SELECT id, sign_id, label, file_name, state_json, created_at
            FROM painelfix_revisions
            WHERE user_id = $1
            ORDER BY created_at DESC
          `,
          [userId]
        ),
      ]);

      res.json({
        presets: presetsRes.rows,
        fonts: fontsRes.rows,
        signs: signsRes.rows,
        exports: exportsRes.rows,
        revisions: revisionsRes.rows,
        syncedAt: new Date().toISOString(),
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro durante sincronização com Aiven.',
      });
    } finally {
      client.release();
    }
  });

  return router;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/api', createApiRouter());

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PainelFix server running on http://0.0.0.0:${PORT}`);
    // Attempt non-blocking DB schema initialization on boot
    ensureDatabaseSchema().catch(() => {});
  });
}

startServer();
