import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import cors from "cors";
import express from "express";
import { api, recordingsDir } from "./api.ts";
import { config, ROOT } from "./config.ts";
import { attachSignaling } from "./signaling.ts";

const app = express();

app.use(cors());
app.use("/api", api);
app.use("/recordings", express.static(recordingsDir));

const webDist = resolve(ROOT, "dist/web");
if (existsSync(webDist)) app.use(express.static(webDist));

const server = createServer(app);
attachSignaling(server);

server.listen(config.port, () => {
  console.log(`ORLive server on http://localhost:${config.port}`);
});
