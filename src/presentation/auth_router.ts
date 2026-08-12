import express from 'express';
import { error } from 'node:console';
import { enableCompileCache } from 'node:module';


import { ConnectToDatabase } from '../dataaccess/connection';
import { Client } from 'pg';

const app = express();

const bcrypt = require('bcrypt');
const saltRounds = 12;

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

app.post('/api/auth/register', async (req, res) => {
  const { email, password } = req.body;

  //   email 正規化
  // バリデーション
  const emailError = validateEmail(email);
  if (emailError) {
    return res.status(400).json({ massage: emailError });
  }
  const passwordError = validatePassword(password);
  if (passwordError) {
    return res.status(400).json({ message: passwordError });
  }

  const normalizedEmail = normalizeEmail(email);
  // password hash
  const hasedPassword = await bcrypt.hash(password, saltRounds);
  // DB insert
  const conn: Client = await ConnectToDatabase();
  const insert = await conn.query(`insert `);

  return res.status(201).json({
    normalizeEmail,
  });
});

app.post('/api/auth/login', (req, res) => {
});

app.post('/api/auth/logout', (req, res) => {
});

app.post('/api/auth/session/refresh', (req, res) => {
});

app.get('/api/auth/me', (req, res) => {
});

app.post('/api/auth/password-reset/request', (req, res) => {
});

app.post('/api/auth/password-reset/confirm', (req, res) => {
});

