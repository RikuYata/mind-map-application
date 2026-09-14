import { showErrorToast, showSuccessToast } from "../toast";
import { renderAppShell } from "./app_shell";

export async function init(token?: string) {
  if (token) {
    renderConfirmShell();
    bindConfirmHandler(token);
  } else {
    renderRequestShell();
    bindRequestHandler();
  }
}

function renderRequestShell(): void {
  const main = renderAppShell({ title: "パスワードリセット" });
  main.innerHTML = `
    <form id="request-form" class="auth-form">
      <label for="reset-email">メールアドレス</label>
      <input id="reset-email" type="email" required autocomplete="username">
      <button id="request-submit" type="submit">リセットメールを送信</button>
    </form>
  `;
}

function bindRequestHandler(): void {
  const formEl = document.getElementById("request-form") as HTMLFormElement | null;
  const emailEl = document.getElementById("reset-email") as HTMLInputElement | null;

  if (!formEl || !emailEl) {
    throw new Error("パスワードリセット画面の要素取得に失敗");
  }

  formEl.addEventListener("submit", async (event) => {
    event.preventDefault();

    try {
      await requestPasswordReset(emailEl.value);
    } catch (error) {
      console.error(error);
    } finally {
      // メールアドレスの存在有無に関わらず同一の案内を表示する（列挙攻撃対策）
      showSuccessToast("メールアドレス宛にリセット手順を送信しました");
    }
  });
}

async function requestPasswordReset(email: string): Promise<void> {
  await fetch("/api/auth/password-reset/request", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

function renderConfirmShell(): void {
  const main = renderAppShell({ title: "新しいパスワードの設定" });
  main.innerHTML = `
    <form id="confirm-form" class="auth-form">
      <label for="new-password">新しいパスワード</label>
      <input id="new-password" type="password" required autocomplete="new-password" minlength="8">
      <button id="confirm-submit" type="submit">パスワードを変更</button>
    </form>
  `;
}

function bindConfirmHandler(token: string): void {
  const formEl = document.getElementById("confirm-form") as HTMLFormElement | null;
  const passwordEl = document.getElementById("new-password") as HTMLInputElement | null;

  if (!formEl || !passwordEl) {
    throw new Error("パスワードリセット画面の要素取得に失敗");
  }

  formEl.addEventListener("submit", async (event) => {
    event.preventDefault();

    try {
      await confirmPasswordReset(token, passwordEl.value);
      showSuccessToast("パスワードを変更しました");
      window.location.replace("/login");
    } catch (error) {
      console.error(error);
      showErrorToast("リセットに失敗しました。リンクの有効期限が切れている可能性があります");
    }
  });
}

async function confirmPasswordReset(token: string, newPassword: string): Promise<void> {
  const response = await fetch("/api/auth/password-reset/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, newPassword }),
  });

  if (!response.ok) {
    throw new Error(`パスワードリセットに失敗: ${response.status}`);
  }
}