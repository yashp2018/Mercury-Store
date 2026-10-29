/**
 * Loads .env for command-line scripts and the worker. The web app (Next.js) loads it by itself.
 * Values already set in the real environment win over the file.
 */
try {
  process.loadEnvFile?.(".env");
} catch {
  // No .env file: rely on the real environment (Docker, systemd, CI).
}

export {};
