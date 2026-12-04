// Einstiegspunkt des API-Servers (wird von systemd gestartet: `tsx src/server/server.ts`).
//
// WICHTIG: dotenv/config MUSS vor allen anderen Imports stehen, da ES-Modul-Imports
// sofort ausgeführt werden. config.ts und lib/push.ts lesen process.env beim Import.
import 'dotenv/config';
import { initializeDatabase, closeDatabase } from './database.js';
import { createApp } from './app.js';
import { PORT, HOST } from './config.js';
import { runCleanupSafely, CLEANUP_INTERVAL_MS } from './lib/cleanup.js';

function startServer() {
  try {
    // Mindestens 32 Zeichen (z. B. `openssl rand -hex 32`): HS256 ist nur so stark wie sein Schlüssel.
    if ((process.env.JWT_SECRET ?? '').length < 32) throw new Error('JWT_SECRET must be set and at least 32 characters long');
    initializeDatabase();
    // Abgelaufene abgesagte Hochzeiten löschen: beim Start und danach stündlich
    runCleanupSafely();
    const cleanupTimer = setInterval(runCleanupSafely, CLEANUP_INTERVAL_MS);
    cleanupTimer.unref();
    const server = createApp().listen(PORT, HOST, () => console.log(`✅ Server running on ${HOST}:${PORT}`));
    process.on('SIGTERM', () => { clearInterval(cleanupTimer); server.close(() => { closeDatabase(); process.exit(0); }); });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
