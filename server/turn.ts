import https from "node:https";
import { config } from "./config.ts";

// The hospital TURN relay uses a self-signed certificate.
const agent = new https.Agent({ rejectUnauthorized: false });

export async function getIceServers() {
  if (!config.turn.enabled) return config.turn.fallbackIceServers;
  try {
    return await new Promise((resolve, reject) => {
      const req = https.get(
        config.turn.credentialsUrl,
        { agent, headers: { "x-api-key": process.env.TURN_API_KEY ?? "" }, timeout: 3000 },
        (res) => {
          let body = "";
          res.on("data", (c) => (body += c));
          res.on("end", () => {
            try {
              resolve(JSON.parse(body).iceServers);
            } catch (e) {
              reject(e);
            }
          });
        },
      );
      req.on("error", reject);
      req.on("timeout", () => req.destroy(new Error("TURN credentials timeout")));
    });
  } catch (err) {
    console.warn("[turn] falling back to STUN:", (err as Error).message);
    return config.turn.fallbackIceServers;
  }
}
