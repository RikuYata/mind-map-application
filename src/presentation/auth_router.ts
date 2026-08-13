import express from 'express';


import { ConnectToDatabase } from '../dataaccess/connection';
import { Client } from 'pg';

export const authRouter = express.Router();

const bcrypt = require('bcrypt');
const saltRounds = 12;

// Eメール正規化の例
// " User@example.com " → "user@example.com"
// " user@example.com ".trim() → "user@example.com"
const normalizeEmail = (value: string): string =>
  value.trim().toLowerCase();

const validateEmail = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return 'email is required';
  }

  const normalized = normalizeEmail(value);

  if (!normalized) {
    return 'email is required';
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return 'email format is invalid';
  }

  return null;
};

const validatePassword = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return 'password is required';
  }

  if (value.length < 8) {
    return 'password must be at least 8 characters';
  }

  return null;
};

authRouter.post('/api/auth/register', async (req, res) => {
  if (!req.body || !req.get('content-type')?.startsWith('application/json')) {
    return res.status(400).json({ message: 'Invalid request' });
  }
  const { email, password } = req.body;

  //   email 正規化
  // バリデーション
  const emailError = validateEmail(email);
  if (emailError) {
    return res.status(400).json({ message: emailError });
  }
  const passwordError = validatePassword(password);
  if (passwordError) {
    return res.status(400).json({ message: passwordError });
  }

  const normalizedEmail = normalizeEmail(email);

  let conn: Client | null = null;
  try {
    // password hash
    const hashedPassword = await bcrypt.hash(password, saltRounds);
    // DB insert
    conn = await ConnectToDatabase();
    await conn.query(`insert into users (email, password_hash) values ($1, $2)`, [normalizedEmail, hashedPassword]);
    return res.status(201).json({
      normalizedEmail,
    });
  } catch (error: any) {
    // postgresqlエラーコード一覧
    // https://www.postgresql.org/docs/18/errcodes-authRouterendix.html
    if (error?.code === '23505') {
      // HTTPステータスコード409について
      // https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Status/409
      // HTTP 409 Conflict はクライアントエラーレスポンスのステータスコードで、
      // リクエストが現在のサーバーの状態と競合したことを示します。
      return res.status(409).json({
        message: 'email is already registered',
      });
    }

    console.error('register error:', error);
    return res.status(500).json({
      message: 'internal server error',
    });
  } finally {
    if (conn) {
      conn.end();
    }
  }


});

authRouter.post('/api/auth/login', async (req, res) => {
  console.log('TODO: /api/auth/login is not implemented yet');
  return res.status(501).json({ message: 'not implemented yet' });
});

authRouter.post('/api/auth/logout', async (req, res) => {
  console.log('TODO: /api/auth/logout is not implemented yet');
  return res.status(501).json({ message: 'not implemented yet' });
});

authRouter.post('/api/auth/session/refresh', async (req, res) => {
  console.log('TODO: /api/auth/session/refresh is not implemented yet');
  return res.status(501).json({ message: 'not implemented yet' });
});

authRouter.get('/api/auth/me', async (req, res) => {
  console.log('TODO: /api/auth/me is not implemented yet');
  return res.status(501).json({ message: 'not implemented yet' });
});

authRouter.post('/api/auth/password-reset/request', async (req, res) => {
  console.log('TODO: /api/auth/password-reset/request is not implemented yet');
  return res.status(501).json({ message: 'not implemented yet' });
});

authRouter.post('/api/auth/password-reset/confirm', async (req, res) => {
  console.log('TODO: /api/auth/password-reset/confirm is not implemented yet');
  return res.status(501).json({ message: 'not implemented yet' });
});

