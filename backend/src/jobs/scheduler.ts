/**
 * Job Scheduler
 *
 * This module sets up scheduled jobs using node-cron.
 * It can be run as a separate process or integrated into the main app.
 *
 * Usage:
 *   - As separate process: npx ts-node src/jobs/scheduler.ts
 *   - Integrated: import { startScheduler } from './jobs/scheduler'
 */

import cron from 'node-cron';
import { processMonthlyResets } from './creditResetJob';

let isRunning = false;

/**
 * Start the job scheduler
 */
export function startScheduler(): void {
  if (isRunning) {
    console.log('[Scheduler] Already running');
    return;
  }

  console.log('[Scheduler] Starting job scheduler...');

  // Run monthly credit resets daily at 1:00 AM
  // This checks for subscriptions that need their credits reset
  cron.schedule('0 1 * * *', async () => {
    console.log('[Scheduler] Running daily credit reset check...');
    try {
      const result = await processMonthlyResets();
      console.log(`[Scheduler] Credit reset complete: ${result.processed} processed, ${result.errors} errors`);
    } catch (error) {
      console.error('[Scheduler] Credit reset failed:', error);
    }
  }, {
    timezone: 'UTC',
  });

  // Alternative: Run at the start of each month at midnight
  // This resets all organizations at once on the 1st
  // cron.schedule('0 0 1 * *', async () => {
  //   console.log('[Scheduler] Running monthly credit reset...');
  //   await processMonthlyResets();
  // });

  isRunning = true;
  console.log('[Scheduler] Job scheduler started');
  console.log('[Scheduler] Scheduled jobs:');
  console.log('  - Credit reset check: Daily at 1:00 AM UTC');
}

/**
 * Stop the scheduler
 */
export function stopScheduler(): void {
  // node-cron doesn't have a built-in stop all mechanism
  // Individual tasks would need to be tracked and stopped
  isRunning = false;
  console.log('[Scheduler] Scheduler stopped');
}

// If run directly as a script
if (require.main === module) {
  console.log('[Scheduler] Running as standalone process');
  startScheduler();

  // Keep the process alive
  process.on('SIGINT', () => {
    console.log('[Scheduler] Shutting down...');
    stopScheduler();
    process.exit(0);
  });
}
