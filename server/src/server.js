import { env } from "./config/env.js";
import app from "./app.js";

let server;
let isShuttingDown = false;

function shutdown(signal, exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`\nReceived ${signal}. Closing ${env.appName} server gracefully...`);

  if (!server) {
    process.exit(exitCode);
  }

  const forceExitTimer = setTimeout(() => {
    console.error("Graceful shutdown timed out. Forcing exit.");
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  server.close((err) => {
    clearTimeout(forceExitTimer);
    if (err) {
      console.error("Error while closing server:", err.message);
      process.exit(1);
    }
    console.log(`${env.appName} server closed cleanly.`);
    process.exit(exitCode);
  });
}

server = app.listen(env.port, () => {
  console.log(
    `${env.appName} API listening on http://localhost:${env.port} (${env.nodeEnv})`
  );
  console.log(`Allowed CORS origins: ${env.allowedOrigins.join(", ")}`);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`Port ${env.port} is already in use.`);
  } else if (err.code === "EACCES") {
    console.error(`Insufficient permissions to bind to port ${env.port}.`);
  } else {
    console.error("Failed to start server:", err.message);
  }
  process.exit(1);
});

process.on("SIGINT", () => shutdown("SIGINT", 0));
process.on("SIGTERM", () => shutdown("SIGTERM", 0));

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
  shutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err);
  shutdown("uncaughtException", 1);
});
