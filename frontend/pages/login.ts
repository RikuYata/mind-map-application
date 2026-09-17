import { showErrorToast } from "../toast";
import { renderAppShell } from "./app_shell";

type PageElements = {
  formEl: HTMLFormElement;
  emailEl: HTMLInputElement;
  passwordEl: HTMLInputElement;
};

export async function init() {
  renderShell();

  const { formEl, emailEl, passwordEl } = getRequiredElements();
  bindLoginHandler(formEl, emailEl, passwordEl);
}

function renderShell(): void {
  const main = renderAppShell({ title: "ログイン" });
  main.innerHTML = `
    <form id="login-form" class="auth-form">
      <label for="login-email">メールアドレス</label>
      <input id="login-email" type="email" required autocomplete="username">
      <label for="login-password">パスワード</label>
      <input id="login-password" type="password" required autocomplete="current-password">
      <button id="login-submit" type="submit">ログイン</button>
    </form>
    <p class="auth-links">
      <a href="/password-reset">パスワードをお忘れですか</a>
      <a href="/register">新規登録はこちら</a>
    </p>
  `;
}

function getRequiredElements(): PageElements {
  const formEl = document.getElementById("login-form") as HTMLFormElement | null;
  const emailEl = document.getElementById("login-email") as HTMLInputElement | null;
  const passwordEl = document.getElementById("login-password") as HTMLInputElement | null;

  if (!formEl || !emailEl || !passwordEl) {
    throw new Error("ログイン画面の要素取得に失敗");
  }

  return { formEl, emailEl, passwordEl };
}

function bindLoginHandler(
  formEl: HTMLFormElement,
  emailEl: HTMLInputElement,
  passwordEl: HTMLInputElement,
): void {
  formEl.addEventListener("submit", async (event) => {
    event.preventDefault();

    try {
      await login(emailEl.value, passwordEl.value);
      window.location.replace("/mind-maps");
    } catch (error) {
      console.error(error);
      showErrorToast("メールアドレスまたはパスワードが正しくありません");
    }
  });
}

export async function login(email: string, password: string): Promise<void> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    throw new Error(`ログインに失敗: ${response.status}`);
  }
}
