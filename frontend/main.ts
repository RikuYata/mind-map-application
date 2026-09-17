import "./style.css";

function normalizePathname(pathname: string): string {
  if (pathname === "/") {
    return pathname;
  }

  return pathname.replace(/\/+$/, "");
}

async function main() {
  const path = normalizePathname(window.location.pathname);

  if (path === "/") {
    window.location.replace("/mind-maps");
    return;
  }

  if (path === "/register") {
    const { init } = await import("./pages/register");
    await init();
  }
  else if (path === "/login") {
    const { init } = await import("./pages/login");
    await init();
  } else if (path === "/password-reset") {
    const { init } = await import("./pages/password_reset");
    await init();
  } else if (/^\/password-reset\/[^/]+$/.test(path)) {
    const token = path.split("/")[2];
    const { init } = await import("./pages/password_reset");
    await init(token);
  } else if (path === "/mind-maps") {
    const { init } = await import("./pages/mind_map_list");
    await init();
  } else if (/^\/mind-maps\/[^/]+$/.test(path)) {
    const { init } = await import("./pages/mind_map_edit");
    await init();
  }
}

main().catch((error) => {
  console.error(error);
});
