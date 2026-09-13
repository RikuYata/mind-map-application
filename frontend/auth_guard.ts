// 保護ページ向けの認証チェック。401はログイン画面へリダイレクトし、それ以外は呼び出し側に委ねる。
export async function requireSession(): Promise<boolean> {
  const response = await fetch("/api/auth/me");

  if (response.status === 401) {
    window.location.replace("/login");
    return false;
  }

  if (!response.ok) {
    throw new Error(`認証状態の確認に失敗: ${response.status}`);
  }

  return true;
}
