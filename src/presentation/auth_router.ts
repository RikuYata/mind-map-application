import express, { NextFunction } from 'express';
import crypto from 'crypto';
import { Client } from 'pg';

import { ConnectToDatabase } from '../dataaccess/connection';
import { findPackageJSON } from 'module';
import { createMailSender } from '../dataaccess/mail_sender';


const isProduction = process.env.NODE_ENV === 'production';
const frontendBaseUrl = process.env.FRONTEND_BASE_URL || 'http://localhost:5173';

const bcrypt = require('bcrypt');
const saltRounds = 12;
const cookieParser = require('cookie-parser');

export const authRouter = express.Router();

const allowedOrigins = new Set([
  'http://localhost:5173',
  'http://localhost:3000',
]);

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

const hashTokenForLookup = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('hex');

const validateBrowserOrigin = (req: any, res: any, next: any) => {
  const origin = req.get('origin');
  const referer = req.get('referer');

  const candidate = origin ?? referer;

  if (!candidate) {
    // ブラウザが Origin を送らない場合は、API クライアント側で明示的に扱う
    return res.status(403).json({ message: 'Invalid origin' });
  }

  try {
    const url = new URL(candidate);
    if (!allowedOrigins.has(url.origin)) {
      return res.status(403).json({ message: 'Invalid origin' });
    }

    return next();
  } catch {
    return res.status(403).json({ message: 'Invalid origin' });
  }
};

export const requireAuthSession = async (req: any, res: any, next: NextFunction) => {
  const sessionId = req.cookies?.session_id;
  const accessToken = req.cookies?.access_token;

  if (!sessionId || !accessToken) {
    // 401は認証情報が不足している場合に返すステータスコード
    // https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Status/401
    return res.status(401).json({ message: 'Unauthorized' });
  }

  return next();
};

export const requireValidSession = async (req: any, res: any, next: NextFunction) => {
  const sessionId = req.cookies?.session_id;
  const accessToken = req.cookies?.access_token;

  if (!sessionId || !accessToken) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  let conn: Client | null = null;
  try {
    conn = await ConnectToDatabase();
    const query = await conn.query(
      `SELECT s.user_id, s.session_version, u.auth_version, a.token_hash, a.expires_at, a.revoked_at
       FROM sessions s
       JOIN access_tokens a
         ON a.session_id = s.id
        AND a.user_id = s.user_id
       JOIN users u
         ON u.id = s.user_id
       WHERE s.id = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
         AND a.revoked_at IS NULL
         AND a.expires_at > NOW()
       LIMIT 1`,
      [sessionId]
    );

    if (query.rowCount === 0) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const accessTokenRow = query.rows[0];

    // パスワード変更等でauth_versionが進んでいれば、revoked_at漏れがあってもここで拒否する
    if (Number(accessTokenRow.session_version) !== Number(accessTokenRow.auth_version)) {
      await conn.query(
        `UPDATE sessions SET revoked_at = NOW(), revoked_session_version = $2 WHERE id = $1 AND revoked_at IS NULL`,
        [sessionId, accessTokenRow.session_version]
      );
      await conn.query(`UPDATE access_tokens SET revoked_at = NOW() WHERE session_id = $1 AND revoked_at IS NULL`, [sessionId]);
      await conn.query(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE session_id = $1 AND revoked_at IS NULL`, [sessionId]);
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const isTokenValid = await bcrypt.compare(accessToken, accessTokenRow.token_hash);
    if (!isTokenValid) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    req.user = { id: accessTokenRow.user_id };
    return next();
  } catch (error) {
    console.error(error);
    return res.status(401).json({ message: 'Unauthorized' });
  } finally {
    if (conn) {
      await conn.end();
    }
  }
};

const csrfProtection = (
  req: any,
  res: any,
  next: any
) => {
  // GET/HEAD/OPTIONSは通常CSRF対象外
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  // req.cookieについて
  // https://expressjs.com/en/5x/api/request/#reqcookies
  const cookieToken = req.cookies?.csrf_token;
  const headerToken = req.get('x-csrf-token');

  if (typeof cookieToken !== 'string' || typeof headerToken !== 'string') {
    return res.status(403).json({ message: 'Invalid CSRF token' });
  }

  // crypto.timingSafeEqual(a, b)について
  // 攻撃者はパスワード比較のわずかなタイミングの違いからパスワードを特定する。それを防ぐ
  // https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b
  const cookieBuf = Buffer.from(cookieToken);
  const headerBuf = Buffer.from(headerToken);
  if (cookieBuf.length !== headerBuf.length || !crypto.timingSafeEqual(cookieBuf, headerBuf)) {
    return res.status(403).json({ message: 'Invalid CSRF token' });
  }

  return next();
};

authRouter.use(cookieParser());

// Origin/Referer検証
// https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Origin
// https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Referer
authRouter.use(validateBrowserOrigin);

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
  if (!req.body || !req.get('content-type')?.startsWith('application/json')) {
    return res.status(400).json({ message: 'Invalid request' });
  }
  const { email, password } = req.body;
  const emailError = validateEmail(email);
  if (emailError) {
    return res.status(401).json({ message: emailError });
  }
  const passwordError = validatePassword(password);
  if (passwordError) {
    return res.status(401).json({ message: passwordError });
  }

  const normalizedEmail = normalizeEmail(email);

  let conn: Client | null = null;
  try {
    //メールとパスワード取得
    conn = await ConnectToDatabase();
    const ret1 = await conn.query(`select id, password_hash, failed_login_count, locked_until, auth_version from users where email = $1`, [normalizedEmail]);
    // メールが存在するか？
    if (ret1.rowCount === 0) {
      return res.status(401).json({ message: `specified email ${normalizedEmail} not exist` });
    }

    const user = ret1.rows[0];

    // ロック解除が未来ならばログイン不可
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      return res.status(423).json({ message: 'account is temporarily locked' });
    }

    // パスワードがあっているか？
    const isPasswordMatch = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordMatch) {
      // PEND: 指数バックオフ未実装。現状は5回失敗で一律15分ロックのみ（ADR 0005 Decision Drivers参照）
      // 失敗をカウント
      const nextFailedCount = Number(user.failed_login_count || 0) + 1;
      await conn.query(`update users set failed_login_count = $1 where email = $2`, [nextFailedCount, normalizedEmail]);
      const LOCKED_FAILURE_LIMIT = 5;
      if (nextFailedCount >= LOCKED_FAILURE_LIMIT) {
        // 5回失敗でアカウントロック
        const lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
        await conn.query(`update users set locked_until = $1 where email = $2`, [lockedUntil, normalizedEmail]);
        return res.status(423).json({ message: 'account is temporarily locked' });
      }
      return res.status(401).json({ message: 'password is incorrect' });
    }

    // パスワード合致
    await conn.query(
      `UPDATE users
   SET failed_login_count = 0,
       locked_until = NULL
   WHERE id = $1`,
      [user.id]
    );

    // 同時有効セッション数の上限は5。超過分は最古のセッションから失効させる
    const MAX_ACTIVE_SESSIONS = 5;
    const activeSessions = await conn.query(
      `SELECT id FROM sessions
       WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY created_at ASC`,
      [user.id]
    );
    if ((activeSessions.rowCount ?? 0) >= MAX_ACTIVE_SESSIONS) {
      const overflowCount = (activeSessions.rowCount ?? 0) - MAX_ACTIVE_SESSIONS + 1;
      const staleSessionIds = activeSessions.rows.slice(0, overflowCount).map((row) => row.id);
      await conn.query(`UPDATE sessions SET revoked_at = NOW() WHERE id = ANY($1)`, [staleSessionIds]);
      await conn.query(`UPDATE access_tokens SET revoked_at = NOW() WHERE session_id = ANY($1) AND revoked_at IS NULL`, [staleSessionIds]);
      await conn.query(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE session_id = ANY($1) AND revoked_at IS NULL`, [staleSessionIds]);
    }

    // expressのセッションライブラリ"express-sessions"を使わない
    // https://expressjs.com/ja/resources/middleware/cookie-session/
    // 理由: 以下の要件に合わないため
    // - セッション情報を PostgreSQL の sessions に持たせたい
    // - refresh_tokens をローテーションしたい
    // - セッションごとに失効・再発行の制御が必要
    // - 所有者チェックと認可ミドルウェアを分離したい
    // - CSRF トークンと Cookie の管理を安全に行いたい

    // セッション情報を作成する
    // セッション情報をそのままブラウザ側で使用するため、DBが自動生成した連番のIDを使うのは危険。
    // そのため明示的に生成したランダムなidを使用する
    const sessionId = crypto.randomBytes(32).toString('hex');
    // 7日
    const sessionExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    // 発行時点のauth_versionをsession_versionとして刻印し、以後の版数不一致判定に用いる
    const sessionVersion = Number(user.auth_version);
    // 1. sessions に新しいセッション row を INSERT
    const ret3 = await conn.query(`insert into sessions (id, user_id, session_version, expires_at) values ($1, $2, $3, $4) returning id`, [sessionId, user.id, sessionVersion, sessionExpiresAt]);
    if (ret3.rowCount === 0) {
      return res.status(500).json({ message: 'Internal Server Error' });
    }
    // 2. access_tokens と refresh_tokens を INSERT
    // 15分
    const accessExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    // 7日
    const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const accessToken = crypto.randomBytes(32).toString('hex');
    const accessTokenHash = await bcrypt.hash(accessToken, saltRounds);
    const refreshToken = crypto.randomBytes(32).toString('hex');
    const refreshTokenHash = await bcrypt.hash(refreshToken, saltRounds);

    await conn.query(
      `INSERT INTO access_tokens (session_id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`,
      [sessionId, user.id, accessTokenHash, accessExpiresAt]
    );
    await conn.query(
      `INSERT INTO refresh_tokens (session_id, user_id, token_hash, rotation_counter, expires_at) VALUES ($1, $2, $3, 0, $4)`,
      [sessionId, user.id, refreshTokenHash, refreshExpiresAt]
    );

    // 3. session_id を HttpOnly Cookie にセット
    res.cookie('session_id', sessionId, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7日
    });
    res.cookie('access_token', accessToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 15 * 60 * 1000, // 15分
    });
    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7日
    });

    // 4. CSRF トークンを発行して Cookie or header に付与
    const csrfToken = crypto.randomBytes(32).toString('hex');
    res.cookie('csrf_token', csrfToken, {
      httpOnly: false, // jsから読めるようにしないとヘッダーにセットできない
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7日
    });

    return res.status(200).json({ message: 'login successful' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Internal Server Error' });
  } finally {
    if (conn) {
      conn.end();
    }
  }
});

// ログイン不能なユーザーを救済するフローのため、認証必須ミドルウェアより前に配置する
authRouter.post('/api/auth/password-reset/request', async (req, res) => {
  const { email } = req.body;
  // 型不正なemailはDBクエリに渡さず、存在しない場合と同様に扱う（列挙攻撃対策のレスポンスと一貫させる）
  if (typeof email !== 'string' || !email.trim()) {
    return res.status(200).json({});
  }

  const normalizedEmail = normalizeEmail(email);

  const resetToken = crypto.randomBytes(32).toString('hex');
  const resetTokenHash = hashTokenForLookup(resetToken);

  let conn: Client | null = null;
  try {
    // 期限は30分
    const resetTokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    conn = await ConnectToDatabase();
    const query = await conn.query(
      `UPDATE users
       SET password_reset_token_hash = $1,
           password_reset_expires_at = $2,
           password_reset_failure_count = 0
       WHERE email = $3`,
      [resetTokenHash, resetTokenExpiresAt, normalizedEmail]
    );
    // 「メールアドレス列挙攻撃」対策としてメールアドレスの存在有無や送信成否に関わらず常に同一のレスポンスを返す
    if (query.rowCount === 0) {
      return res.status(200).json({});
    }

  } catch (error) {
    return res.status(500).json({ message: "Internal Server Error" });
  } finally {
    if (conn) {
      await conn.end();
    }
  }

  // URLの構築
  const resetUrl = `${frontendBaseUrl}/password-reset/${resetToken}`;
  //TODO パスワードリセット要求のメールを送信する
  const mailSender = createMailSender();
  await mailSender.sendPasswordResetEmail(normalizedEmail, resetUrl);

  // ⚠️本番厳禁 開発環境ではブラウザからリセットページに遷移させるため、bodyにリセットURLを付与する
  const body: { message?: string; devResetUrl?: string } = {};
  if (!isProduction) {
    body.devResetUrl = resetUrl;
  }
  return res.status(200).json(body);
});

authRouter.post('/api/auth/password-reset/confirm', async (req, res) => {
  // リセットトークン, パスワードの検証

  const { token, newPassword } = req.body;
  if (typeof token !== 'string' || !token.trim()) {
    return res.status(400).json({ message: 'invalid request' });
  }

  const MAX_RESET_FAILURES = 5;
  const tokenHash = hashTokenForLookup(token);
  let conn: Client | null = null;
  try {
    conn = await ConnectToDatabase();
    await conn.query('BEGIN');
    // FOR UPDATE で行ロックし、照合〜更新間の同一トークン二重使用(TOCTOU)を防ぐ
    const query = await conn.query(
      `SELECT id, password_reset_failure_count
      from users
      where password_reset_token_hash = $1
      and password_reset_expires_at > NOW()
      FOR UPDATE`,
      [tokenHash]
    );

    // 存在しないトークンと期限切れ・失効済みトークンを区別しない
    if (query.rowCount === 0) {
      await conn.query('ROLLBACK');
      return res.status(400).json({ message: 'invalid or expired token' });
    }

    const user = query.rows[0];
    if (Number(user.password_reset_failure_count) >= MAX_RESET_FAILURES) {
      await conn.query('ROLLBACK');
      return res.status(400).json({ message: 'invalid or expired token' });
    }

    // トークン一致後の後続検証。失敗時は failure_count を加算し、上限到達でトークンを失効させる
    const passwordError = validatePassword(newPassword);
    if (passwordError) {
      const nextFailureCount = Number(user.password_reset_failure_count) + 1;
      if (nextFailureCount >= MAX_RESET_FAILURES) {
        await conn.query(
          `UPDATE users SET password_reset_failure_count = $1, password_reset_token_hash = NULL, password_reset_expires_at = NULL WHERE id = $2`,
          [nextFailureCount, user.id]
        );
      } else {
        await conn.query(`UPDATE users SET password_reset_failure_count = $1 WHERE id = $2`, [nextFailureCount, user.id]);
      }
      await conn.query('COMMIT');
      return res.status(400).json({ message: passwordError });
    }

    const newHashedPassword = await bcrypt.hash(newPassword, saltRounds);

    await conn.query(
      `UPDATE users
      set password_hash = $1,
      password_reset_token_hash = NULL,
      password_reset_expires_at = NULL,
      password_reset_failure_count = 0
      where id = $2`,
      [newHashedPassword, user.id]
    );

    // auth_versionを進め、revoked_atの更新漏れがあっても版数不一致で認証を拒否できるようにする
    await conn.query(`UPDATE users SET auth_version = auth_version + 1 WHERE id = $1`, [user.id]);
    // パスワード変更時は全端末のセッションを即時失効させる
    await conn.query(`UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, [user.id]);
    await conn.query(`UPDATE access_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, [user.id]);
    await conn.query(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, [user.id]);
    await conn.query('COMMIT');

    return res.status(200).json({ message: 'password reset successful' });


  } catch (error) {
    if (conn) await conn.query('ROLLBACK');
    console.error('password reset confirm error:', error);
    return res.status(500).json({ message: 'Internal Server Error' });
  } finally {
    if (conn) {
      conn.end();
    }
  }
});

//
// ⚠️ ここから先が認証済み
//
authRouter.use(requireAuthSession);
authRouter.use(csrfProtection);

// アクセストークンのリフレッシュはアクセストークン失効後に行うため、アクセストークン検証前に処理する
authRouter.post('/api/auth/session/refresh', async (req, res) => {
  //   req.cookies.session_id と req.cookies.refresh_token を取得。どちらか欠けたら401。
  if (!req.cookies.session_id || !req.cookies.refresh_token) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  // sessions と refresh_tokens をJOINし、session_id 一致・revoked_at IS NULL・expires_at > NOW() で照合（requireValidSessionのaccess_token版と同じパターン）。
  let conn: Client | null = null;
  try {
    conn = await ConnectToDatabase();
    const query = await conn.query(
      `SELECT s.user_id, s.session_version, u.auth_version, r.id AS refresh_token_id, r.token_hash, r.rotation_counter
       FROM sessions s
       JOIN refresh_tokens r
         ON r.session_id = s.id
        AND r.user_id = s.user_id
       JOIN users u
         ON u.id = s.user_id
       WHERE s.id = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
         AND r.revoked_at IS NULL
         AND r.expires_at > NOW()
       LIMIT 1`,
      [req.cookies.session_id]);

    if (query.rowCount === 0) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    // パスワード変更等でauth_versionが進んでいれば、revoked_at漏れがあってもここで拒否する
    if (Number(query.rows[0].session_version) !== Number(query.rows[0].auth_version)) {
      await conn.query(
        `UPDATE sessions SET revoked_at = NOW(), revoked_session_version = $2 WHERE id = $1 AND revoked_at IS NULL`,
        [req.cookies.session_id, query.rows[0].session_version]
      );
      await conn.query(`UPDATE access_tokens SET revoked_at = NOW() WHERE session_id = $1 AND revoked_at IS NULL`, [req.cookies.session_id]);
      await conn.query(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE session_id = $1 AND revoked_at IS NULL`, [req.cookies.session_id]);
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const userId = query.rows[0].user_id;
    const activeRefreshTokenId = query.rows[0].refresh_token_id;
    const activeRefreshTokenHash = query.rows[0].token_hash;

    // bcrypt.compare(rawRefreshToken, token_hash) で一致確認。
    const isTokenValid = await bcrypt.compare(req.cookies.refresh_token, activeRefreshTokenHash);

    // 現行の有効なrefresh_tokenと不一致 = ローテーション済みトークンの再利用（盗難の疑い）としてセッション全体を即失効する
    if (!isTokenValid) {
      try {
        await conn.query('BEGIN');
        await conn.query(`UPDATE sessions SET revoked_at = NOW() WHERE id = $1`, [req.cookies.session_id]);
        await conn.query(`UPDATE access_tokens SET revoked_at = NOW() WHERE session_id = $1 AND revoked_at IS NULL`, [req.cookies.session_id]);
        await conn.query(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE session_id = $1 AND revoked_at IS NULL`, [req.cookies.session_id]);
        await conn.query('COMMIT');
      } catch (revokeError) {
        await conn.query('ROLLBACK');
        throw revokeError;
      }

      res.clearCookie('session_id', { path: '/', httpOnly: true, secure: isProduction, sameSite: 'lax' });
      res.clearCookie('access_token', { path: '/', httpOnly: true, secure: isProduction, sameSite: 'lax' });
      res.clearCookie('refresh_token', { path: '/', httpOnly: true, secure: isProduction, sameSite: 'lax' });
      res.clearCookie('csrf_token', { path: '/', httpOnly: false, secure: isProduction, sameSite: 'lax' });

      return res.status(401).json({ message: 'Unauthorized' });
    }

    // 一致OKなら：
    // 古いrefresh_tokenをrevoked_at = NOW()、replaced_by_token_hashに新ハッシュをセット。
    // 新しいaccess_token・refresh_tokenを生成しbcrypt.hashでDB保存（rotation_counterをインクリメント）。
    const nextRotationCounter = Number(query.rows[0].rotation_counter) + 1;

    const newRefreshToken = crypto.randomBytes(32).toString('hex');
    const newRefreshTokenHash = await bcrypt.hash(newRefreshToken, saltRounds);
    const newAccessToken = crypto.randomBytes(32).toString('hex');
    const newAccessTokenHash = await bcrypt.hash(newAccessToken, saltRounds);

    const accessExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    try {
      await conn.query('BEGIN');
      // 古いrefresh_tokenを失効させ、置き換え先ハッシュと最終使用時刻を記録（reuse検知用に行は残す）
      await conn.query(
        `UPDATE refresh_tokens SET revoked_at = NOW(), replaced_by_token_hash = $1, last_used_at = NOW() WHERE id = $2`,
        [newRefreshTokenHash, activeRefreshTokenId]
      );
      // rotation_counterは新しい行に引き継いでインクリメント
      await conn.query(
        `INSERT INTO refresh_tokens (session_id, user_id, token_hash, rotation_counter, expires_at) VALUES ($1, $2, $3, $4, $5)`,
        [req.cookies.session_id, userId, newRefreshTokenHash, nextRotationCounter, refreshExpiresAt]
      );

      // 古いaccess_tokenを失効させ、新しい行を発行
      await conn.query(
        `UPDATE access_tokens SET revoked_at = NOW() WHERE session_id = $1 AND revoked_at IS NULL`,
        [req.cookies.session_id]
      );
      await conn.query(
        `INSERT INTO access_tokens (session_id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`,
        [req.cookies.session_id, userId, newAccessTokenHash, accessExpiresAt]
      );
      await conn.query('COMMIT');
    } catch (rotationError) {
      await conn.query('ROLLBACK');
      throw rotationError;
    }

    res.cookie('access_token', newAccessToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 15 * 60 * 1000, // 15分
    });
    res.cookie('refresh_token', newRefreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7日
    });

    return res.status(200).json({ message: 'session refreshed' });

  } catch (error) {
    console.error('session refresh error:', error);
    return res.status(500).json({ message: 'Internal Server Error' });
  } finally {
    if (conn) {
      await conn.end();
    }
  }
});

authRouter.use(requireValidSession);

authRouter.post('/api/auth/logout', async (req: any, res) => {
  const userId = req.user.id;
  const sessionId = req.cookies?.session_id;

  let conn: Client | null = null;
  try {
    conn = await ConnectToDatabase();

    await conn.query('BEGIN');
    const query1 = await conn.query(`update sessions set revoked_at = NOW() where id = $1 and user_id = $2 and revoked_at is null`, [sessionId, userId]);
    const query2 = await conn.query(`update access_tokens set revoked_at = NOW() where session_id = $1 and user_id = $2 and revoked_at is null`, [sessionId, userId]);
    const query3 = await conn.query(`update refresh_tokens set revoked_at = NOW() where session_id = $1 and user_id = $2 and revoked_at is null`, [sessionId, userId]);

    await conn.query(`COMMIT`);

    // 0件でもクッキーをクリアし、200を返す
    res.clearCookie('session_id', { path: '/', httpOnly: true, secure: isProduction, sameSite: 'lax' });
    res.clearCookie('access_token', { path: '/', httpOnly: true, secure: isProduction, sameSite: 'lax' });
    res.clearCookie('refresh_token', { path: '/', httpOnly: true, secure: isProduction, sameSite: 'lax' });
    res.clearCookie('csrf_token', { path: '/', httpOnly: false, secure: isProduction, sameSite: 'lax' });

    return res.status(200).json({ message: 'logout successful' });

  } catch (error) {
    console.error('logout error:', error);
    if (conn) {
      await conn.query('ROLLBACK');
    }
    return res.status(500).json({ message: "Internal Server Error" });
  } finally {
    if (conn) {
      (await conn).end();
    }
  }

});


authRouter.get('/api/auth/me', async (req: any, res) => {
  const sessionId = req.cookies?.session_id;
  const userId = req.user?.id;

  if (!sessionId || !userId) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  let conn: Client | null = null;
  try {
    conn = await ConnectToDatabase();
    const query = await conn.query(
      `SELECT s.user_id, u.email
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = $1
         AND s.user_id = $2
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
       LIMIT 1`,
      [sessionId, userId]
    );

    if (query.rowCount === 0) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const row = query.rows[0];
    return res.status(200).json({
      id: row.user_id,
      email: row.email,
    });
  } catch (error) {
    console.error('me error:', error);
    return res.status(500).json({ message: 'Internal Server Error' });
  } finally {
    if (conn) {
      await conn.end();
    }
  }
});

