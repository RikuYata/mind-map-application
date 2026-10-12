import express from "express";
import morgan from "morgan";
import path from "path";

import "dotenv/config"

import { mindMapRouter } from "./presentation/mindmap_router";
import { nodeRouter } from "./presentation/node_router";
import { authRouter } from "./presentation/auth_router";


const app = express();
const port = Number(process.env.PORT) || 3000;
const frontendDist = path.join(__dirname, "..", "dist-frontend");

app.use(morgan("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(authRouter);
app.use(mindMapRouter);
app.use(nodeRouter);

app.use(ErrorHandler);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use(express.static(frontendDist));

const sendIndexHtml = (_req: express.Request, res: express.Response) => {
  res.sendFile(path.join(frontendDist, "index.html"));
};

// "/mind-maps"へリダイレクト
app.get("/", (req: express.Request, res: express.Response) => {
  return res.redirect(303, "/mind-maps");
});

app.get("/login", sendIndexHtml);

app.get("/register", sendIndexHtml);

app.get("/password-reset", sendIndexHtml);

app.get("/password-reset/:token", sendIndexHtml);

app.get("/mind-maps", sendIndexHtml);

app.get("/mind-maps/:mindMapsId", sendIndexHtml);

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});

function ErrorHandler(err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) {
  res.status(500).send({
    message: 'Unexpected error occured'
  });
}
