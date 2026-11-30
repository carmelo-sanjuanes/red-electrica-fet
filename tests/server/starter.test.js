import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../server/app.js';

describe('arranque sin datos de ejemplo', () => {
  it('crea solo los canales del chat', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rfet-starter-'));
    const app = createApp({ dbPath: path.join(dir, 'db.sqlite'), seed: false, log: false, distDir: null });
    const db = app.locals.db;
    expect(db.prepare('SELECT COUNT(*) FROM channels').pluck().get()).toBe(4);
    for (const t of ['members', 'posts', 'jobs', 'courses', 'forum_threads']) {
      const exists = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t);
      if (exists) expect(db.prepare(`SELECT COUNT(*) FROM ${t}`).pluck().get()).toBe(0);
    }
    app.locals.close();
  });
});
