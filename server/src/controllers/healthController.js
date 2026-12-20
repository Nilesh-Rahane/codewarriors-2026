import { env } from "../config/env.js";

export function getHealth(_req, res) {
  res.status(200).json({
    application: env.appName,
    status: "healthy",
    timestamp: new Date().toISOString(),
    environment: env.nodeEnv,
  });
}
