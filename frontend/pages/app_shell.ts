type AppShellOptions = {
  title: string;
  description?: string;
  rightActionHtml?: string;
};

export function renderAppShell(options: AppShellOptions): HTMLElement {
  const mountPoint = document.getElementById("map");
  if (!mountPoint) {
    throw new Error("#map が見つかりません");
  }

  mountPoint.innerHTML = "";

  const app = document.createElement("div");
  app.className = "app-shell";

  const header = document.createElement("header");
  header.className = "app-shell__header";

  const headerLeft = document.createElement("div");
  headerLeft.className = "app-shell__header-left";

  const title = document.createElement("h1");
  title.className = "app-shell__title";
  title.textContent = options.title;
  headerLeft.appendChild(title);

  if (options.description) {
    const description = document.createElement("p");
    description.className = "app-shell__description";
    description.textContent = options.description;
    headerLeft.appendChild(description);
  }

  header.appendChild(headerLeft);

  if (options.rightActionHtml) {
    const headerRight = document.createElement("div");
    headerRight.className = "app-shell__header-right";
    headerRight.innerHTML = options.rightActionHtml;
    header.appendChild(headerRight);
  }

  const main = document.createElement("main");
  main.className = "app-shell__main";
  main.id = "page-content";

  const footer = document.createElement("footer");
  footer.className = "app-shell__footer";
  footer.textContent = "Mind Map Application";

  app.appendChild(header);
  app.appendChild(main);
  app.appendChild(footer);
  mountPoint.appendChild(app);

  return main;
}