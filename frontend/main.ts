import "./style.css";

const path = window.location.pathname;

async function main() {
  if (path === "/mind-maps") {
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
