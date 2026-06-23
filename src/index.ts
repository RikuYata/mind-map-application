import cors from "cors";
import express from "express";
import morgan from "morgan"

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(morgan("dev"));
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
