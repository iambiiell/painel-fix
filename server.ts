import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  checkDatabaseHealth,
  ensureDatabaseSchema,
  getPool,
} from './server/db.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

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
  // 1. painelfix_presets
  // ---------------------------------------------------------------------------
  router.get('/presets', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;
    try {
      const result = await pool.query(`
        SELECT id, name, description, sign_mode, config_json, is_builtin, is_active, created_at, updated_at
        FROM painelfix_presets
        WHERE is_active = TRUE
        ORDER BY is_builtin DESC, created_at ASC, name ASC
      `);
      res.json({ presets: result.rows });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao listar presets.',
      });
    }
  });

  router.post('/presets', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;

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
    const isBuiltin = Boolean(body.is_builtin);

    try {
      const result = await pool.query(
        `
          INSERT INTO painelfix_presets (id, name, description, sign_mode, config_json, is_builtin, is_active, updated_at)
          VALUES ($1, $2, $3, $4, $5::jsonb, $6, TRUE, NOW())
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            description = EXCLUDED.description,
            sign_mode = EXCLUDED.sign_mode,
            config_json = EXCLUDED.config_json,
            is_active = TRUE,
            updated_at = NOW()
          RETURNING id, name, description, sign_mode, config_json, is_builtin, is_active, created_at, updated_at
        `,
        [id, name, description, signMode, JSON.stringify(configJson), isBuiltin]
      );
      res.status(201).json({ preset: result.rows[0] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao salvar preset.',
      });
    }
  });

  const handleUpdatePreset = async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;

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
      const result = await pool.query(
        `
          INSERT INTO painelfix_presets (id, name, description, sign_mode, config_json, is_builtin, is_active, updated_at)
          VALUES ($1, $2, $3, $4, $5::jsonb, FALSE, TRUE, NOW())
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            description = EXCLUDED.description,
            sign_mode = EXCLUDED.sign_mode,
            config_json = EXCLUDED.config_json,
            updated_at = NOW()
          RETURNING id, name, description, sign_mode, config_json, is_builtin, is_active, created_at, updated_at
        `,
        [id, name, description, signMode, JSON.stringify(configJson)]
      );
      res.json({ preset: result.rows[0] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao atualizar preset.',
      });
    }
  };

  router.put('/presets/:id', handleUpdatePreset);
  router.patch('/presets/:id', handleUpdatePreset);

  router.delete('/presets/:id', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;

    const id = asString(req.params.id).trim();
    if (!id) {
      res.status(400).json({ error: 'ID do preset inválido.' });
      return;
    }
    try {
      await pool.query(
        `DELETE FROM painelfix_presets WHERE id = $1 AND is_builtin = FALSE`,
        [id]
      );
      res.json({ ok: true, id });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao excluir preset.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 2. painelfix_fonts
  // ---------------------------------------------------------------------------
  router.get('/fonts', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;
    try {
      const result = await pool.query(`
        SELECT id, name, font_family, category, source_type, file_format, storage_url, is_active, created_at, updated_at
        FROM painelfix_fonts
        WHERE is_active = TRUE
        ORDER BY CASE WHEN source_type = 'upload' THEN 0 ELSE 1 END, created_at DESC, name ASC
      `);
      res.json({ fonts: result.rows });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao listar fontes.',
      });
    }
  });

  router.post('/fonts', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;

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
      const result = await pool.query(
        `
          INSERT INTO painelfix_fonts (id, name, font_family, category, source_type, file_format, storage_url, is_active, updated_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            font_family = EXCLUDED.font_family,
            category = EXCLUDED.category,
            source_type = EXCLUDED.source_type,
            file_format = EXCLUDED.file_format,
            storage_url = COALESCE(EXCLUDED.storage_url, painelfix_fonts.storage_url),
            is_active = EXCLUDED.is_active,
            updated_at = NOW()
          RETURNING id, name, font_family, category, source_type, file_format, storage_url, is_active, created_at, updated_at
        `,
        [id, name, fontFamily, category, sourceType, fileFormat, storageUrl, isActive]
      );
      res.status(201).json({ font: result.rows[0] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao salvar fonte.',
      });
    }
  });

  router.delete('/fonts/:id', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;

    const id = asString(req.params.id).trim();
    if (!id) {
      res.status(400).json({ error: 'ID da fonte inválido.' });
      return;
    }
    try {
      await pool.query(
        `UPDATE painelfix_fonts SET is_active = FALSE, updated_at = NOW() WHERE id = $1 AND source_type = 'upload'`,
        [id]
      );
      res.json({ ok: true, id });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao remover fonte.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 3. painelfix_signs (Full CRUD: GET, POST, PUT/PATCH, DELETE)
  // ---------------------------------------------------------------------------
  router.get('/signs', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;
    try {
      const result = await pool.query(`
        SELECT id, title, line_number, primary_destination, secondary_route, auxiliary_text,
               sign_mode, preset_id, canvas_width, canvas_height, transparent_bg,
               state_json, created_at, updated_at
        FROM painelfix_signs
        ORDER BY updated_at DESC, created_at DESC
      `);
      res.json({ signs: result.rows });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao listar letreiros.',
      });
    }
  });

  router.get('/signs/:id', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;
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
          WHERE id = $1
        `,
        [id]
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
    req: Request,
    res: Response,
    forcedId?: string
  ) => {
    const pool = await requireDb(req, res);
    if (!pool) return;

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
      const result = await pool.query(
        `
          INSERT INTO painelfix_signs (
            id, title, line_number, primary_destination, secondary_route, auxiliary_text,
            sign_mode, preset_id, canvas_width, canvas_height, transparent_bg, state_json, updated_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, NOW())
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
          RETURNING id, title, line_number, primary_destination, secondary_route, auxiliary_text,
                    sign_mode, preset_id, canvas_width, canvas_height, transparent_bg,
                    state_json, created_at, updated_at
        `,
        [
          id,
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

  router.post('/signs', (req, res) => upsertSign(req, res));
  router.put('/signs/:id', (req, res) => {
    const id = asString(req.params.id).trim();
    if (!id) {
      res.status(400).json({ error: 'ID do letreiro inválido.' });
      return;
    }
    return upsertSign(req, res, id);
  });

  router.patch('/signs/:id', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;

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
            title = $2,
            line_number = $3,
            primary_destination = $4,
            secondary_route = $5,
            auxiliary_text = $6,
            sign_mode = $7,
            preset_id = $8,
            canvas_width = $9,
            canvas_height = $10,
            transparent_bg = $11,
            state_json = $12::jsonb,
            updated_at = NOW()
          WHERE id = $1
          RETURNING id, title, line_number, primary_destination, secondary_route, auxiliary_text,
                    sign_mode, preset_id, canvas_width, canvas_height, transparent_bg,
                    state_json, created_at, updated_at
        `,
        [
          id,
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

  router.delete('/signs/:id', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;
    const id = asString(req.params.id).trim();
    if (!id) {
      res.status(400).json({ error: 'ID do letreiro inválido.' });
      return;
    }
    try {
      await pool.query(`DELETE FROM painelfix_signs WHERE id = $1`, [id]);
      res.json({ ok: true, id });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao excluir letreiro.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 4. painelfix_exports
  // ---------------------------------------------------------------------------
  router.get('/exports', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;
    try {
      const result = await pool.query(`
        SELECT id, sign_id, output_filename, width, height, file_size_bytes, metadata_json, created_at
        FROM painelfix_exports
        ORDER BY created_at DESC, id DESC
        LIMIT 50
      `);
      res.json({ exports: result.rows });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao listar exportações.',
      });
    }
  });

  router.post('/exports', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;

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
          INSERT INTO painelfix_exports (sign_id, output_filename, width, height, file_size_bytes, metadata_json)
          VALUES ($1, $2, $3, $4, $5, $6::jsonb)
          RETURNING id, sign_id, output_filename, width, height, file_size_bytes, metadata_json, created_at
        `,
        [signId, outputFilename, width, height, fileSizeBytes, JSON.stringify(metadataJson)]
      );
      res.status(201).json({ exportRecord: result.rows[0] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao registrar exportação.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 4b. painelfix_revisions (Saved Edit Checkpoints for Restore & Redo)
  // ---------------------------------------------------------------------------
  router.get('/revisions', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;
    const signIdFilter = asNullableString(req.query.sign_id);
    try {
      const result = signIdFilter
        ? await pool.query(
            `
              SELECT id, sign_id, label, file_name, state_json, created_at
              FROM painelfix_revisions
              WHERE sign_id = $1
              ORDER BY created_at DESC
            `,
            [signIdFilter]
          )
        : await pool.query(`
            SELECT id, sign_id, label, file_name, state_json, created_at
            FROM painelfix_revisions
            ORDER BY created_at DESC
          `);
      res.json({ revisions: result.rows });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao listar edições salvas.',
      });
    }
  });

  router.post('/revisions', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;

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
      const result = await pool.query(
        `
          INSERT INTO painelfix_revisions (id, sign_id, label, file_name, state_json)
          VALUES ($1, $2, $3, $4, $5::jsonb)
          ON CONFLICT (id) DO UPDATE SET
            label = EXCLUDED.label,
            file_name = EXCLUDED.file_name,
            state_json = EXCLUDED.state_json
          RETURNING id, sign_id, label, file_name, state_json, created_at
        `,
        [id, signId, label, fileName, JSON.stringify(body.state_json)]
      );
      res.status(201).json({ revision: result.rows[0] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao salvar edição.',
      });
    }
  });

  router.delete('/revisions/:id', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;
    const id = asString(req.params.id).trim();
    if (!id) {
      res.status(400).json({ error: 'ID da edição inválido.' });
      return;
    }
    try {
      await pool.query(`DELETE FROM painelfix_revisions WHERE id = $1`, [id]);
      res.json({ ok: true, id });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao excluir edição salva.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 5. Full Sync Endpoint (local <-> Aiven reconciliation)
  // ---------------------------------------------------------------------------
  router.post('/sync', async (req: Request, res: Response) => {
    const pool = await requireDb(req, res);
    if (!pool) return;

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
        await client.query(`DELETE FROM painelfix_signs WHERE id = $1`, [delId]);
      }

      for (const s of signs) {
        if (!isPlainObject(s)) continue;
        const id = asNullableString(s.id);
        if (!id) continue;
        await client.query(
          `
            INSERT INTO painelfix_signs (
              id, title, line_number, primary_destination, secondary_route, auxiliary_text,
              sign_mode, preset_id, canvas_width, canvas_height, transparent_bg, state_json, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, NOW())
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
          `,
          [
            id,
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
        const id = asNullableString(p.id);
        const name = asString(p.name).trim();
        if (!id || !name) continue;
        await client.query(
          `
            INSERT INTO painelfix_presets (id, name, description, sign_mode, config_json, is_builtin, is_active, updated_at)
            VALUES ($1, $2, $3, $4, $5::jsonb, FALSE, TRUE, NOW())
            ON CONFLICT (id) DO UPDATE SET
              name = EXCLUDED.name,
              description = EXCLUDED.description,
              sign_mode = EXCLUDED.sign_mode,
              config_json = EXCLUDED.config_json,
              updated_at = NOW()
          `,
          [
            id,
            name,
            asString(p.description, ''),
            p.sign_mode === 'petropolis' ? 'petropolis' : 'led',
            JSON.stringify(isPlainObject(p.config_json) ? p.config_json : {}),
          ]
        );
      }

      for (const f of fonts) {
        if (!isPlainObject(f)) continue;
        const id = asNullableString(f.id);
        const name = asString(f.name).trim();
        const fontFamily = asString(f.font_family).trim();
        if (!id || !name || !fontFamily) continue;
        await client.query(
          `
            INSERT INTO painelfix_fonts (id, name, font_family, category, source_type, file_format, storage_url, is_active, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
            ON CONFLICT (id) DO UPDATE SET
              name = EXCLUDED.name,
              font_family = EXCLUDED.font_family,
              category = EXCLUDED.category,
              source_type = EXCLUDED.source_type,
              file_format = EXCLUDED.file_format,
              storage_url = COALESCE(EXCLUDED.storage_url, painelfix_fonts.storage_url),
              is_active = EXCLUDED.is_active,
              updated_at = NOW()
          `,
          [
            id,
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
            INSERT INTO painelfix_exports (sign_id, output_filename, width, height, file_size_bytes, metadata_json)
            VALUES ($1, $2, $3, $4, $5, $6::jsonb)
          `,
          [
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
        await client.query(`DELETE FROM painelfix_revisions WHERE id = $1`, [delRevId]);
      }

      for (const rev of revisions) {
        if (!isPlainObject(rev)) continue;
        const revId = asNullableString(rev.id);
        const revSignId = asNullableString(rev.sign_id);
        const revLabel = asString(rev.label).trim();
        if (!revId || !revSignId || !revLabel || !isPlainObject(rev.state_json)) continue;
        await client.query(
          `
            INSERT INTO painelfix_revisions (id, sign_id, label, file_name, state_json)
            VALUES ($1, $2, $3, $4, $5::jsonb)
            ON CONFLICT (id) DO UPDATE SET
              label = EXCLUDED.label,
              file_name = EXCLUDED.file_name,
              state_json = EXCLUDED.state_json
          `,
          [
            revId,
            revSignId,
            revLabel,
            asString(rev.file_name, '').trim(),
            JSON.stringify(rev.state_json),
          ]
        );
      }

      await client.query('COMMIT');

      const [presetsRes, fontsRes, signsRes, exportsRes, revisionsRes] = await Promise.all([
        pool.query(`
          SELECT id, name, description, sign_mode, config_json, is_builtin, is_active, created_at, updated_at
          FROM painelfix_presets
          WHERE is_active = TRUE
          ORDER BY is_builtin DESC, created_at ASC, name ASC
        `),
        pool.query(`
          SELECT id, name, font_family, category, source_type, file_format, storage_url, is_active, created_at, updated_at
          FROM painelfix_fonts
          WHERE is_active = TRUE
          ORDER BY CASE WHEN source_type = 'upload' THEN 0 ELSE 1 END, created_at DESC, name ASC
        `),
        pool.query(`
          SELECT id, title, line_number, primary_destination, secondary_route, auxiliary_text,
                 sign_mode, preset_id, canvas_width, canvas_height, transparent_bg,
                 state_json, created_at, updated_at
          FROM painelfix_signs
          ORDER BY updated_at DESC, created_at DESC
        `),
        pool.query(`
          SELECT id, sign_id, output_filename, width, height, file_size_bytes, metadata_json, created_at
          FROM painelfix_exports
          ORDER BY created_at DESC, id DESC
          LIMIT 50
        `),
        pool.query(`
          SELECT id, sign_id, label, file_name, state_json, created_at
          FROM painelfix_revisions
          ORDER BY created_at DESC
        `),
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
