import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // 実DB(Postgres)を共有するテストが並列実行で競合しないよう直列化
    fileParallelism: false,
  },
});
