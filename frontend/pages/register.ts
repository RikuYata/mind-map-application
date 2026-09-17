import { showErrorToast, showSuccessToast } from "../toast";
import { renderAppShell } from "./app_shell";
import { login } from "./login";

type PageElements = {
  formEl: HTMLFormElement;
  emailEl: HTMLInputElement;
  passwordEl: HTMLInputElement;
};

export async function init() {
  renderShell();
  bindRegisterHandler();
}

function renderShell(): void {
  const main = renderAppShell({ title: "登録" });

  main.innerHTML = `
  <form id="register-form" class="auth-form">
  <label for="register-email">メールアドレス</label>
  <input id="register-email" type="email" required autocomplete="username">
  <label for="register-password">パスワード</label>
  <input id="register-password" type="password" required autocomplete="current-password">
  <button id="register-submit" type="submit">登録</button>
</form>
`;
}

function bindRegisterHandler(): void {
  const formEl = document.getElementById("register-form") as HTMLFormElement | null;
  const emailEl = document.getElementById("register-email") as HTMLInputElement | null;
  const passwordEl = document.getElementById("register-password") as HTMLInputElement | null;

  if (!formEl || !emailEl || !passwordEl) {
    throw new Error("登録画面の要素取得に失敗");
  }

  formEl.addEventListener("submit", async (event) => {
    event.preventDefault();

    try {
      await registerAccount(emailEl.value, passwordEl.value);
      showSuccessToast("アカウントの登録に成功しました");
      // 登録成功後は一覧画面へ遷移させる
      await login(emailEl.value, passwordEl.value);
      window.location.replace("/mind-maps");
    } catch (error) {
      console.error(error);
      showErrorToast("登録に失敗しました");
    }
  });

}

async function registerAccount(email: string, password: string) {

  const response = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });

  if (!response.ok) {
    throw new Error(`アカウント登録に失敗: ${response.status}`)
  }


}