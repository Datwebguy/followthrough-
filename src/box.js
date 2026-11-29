import { readFile } from 'node:fs/promises';
import { setSetting, getSetting } from './settings.js';

// Copies proof into the user's Box, through the Box connector: Followthrough / <case title>.
export function createBox({ db, gateway, log = console.log }) {
  async function folder(name, parentId) {
    try {
      const f = await gateway.request('box', 'POST', '/2.0/folders', { json: { name, parent: { id: parentId } } });
      return f.id;
    } catch (err) {
      // Already there: Box answers 409 and names the existing folder.
      const id = err.body?.context_info?.conflicts?.[0]?.id ?? err.body?.context_info?.conflicts?.id;
      if (err.status === 409 && id) return id;
      throw err;
    }
  }

  async function root() {
    const saved = getSetting(db, 'box_root_id');
    if (saved) return saved;
    const id = await folder('Followthrough', '0');
    setSetting(db, 'box_root_id', id);
    return id;
  }

  const safe = (s) => String(s).replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Case';

  // Uploads every proof file not yet in Box. Returns how many went up.
  async function sync(limit = 10) {
    const rows = db.prepare(`SELECT e.*, c.title, c.id AS cid FROM evidence e JOIN cases c ON c.id = e.case_id
      WHERE e.box_file_id = '' AND e.local_path IS NOT NULL ORDER BY e.id LIMIT ?`).all(limit);
    let done = 0;
    for (const e of rows) {
      try {
        const parent = await folder(`${safe(e.title)} (${e.cid})`, await root());
        const fd = new FormData();
        fd.append('attributes', JSON.stringify({ name: `${e.id}-${e.name}`, parent: { id: parent } }));
        fd.append('file', new Blob([await readFile(e.local_path)], { type: e.mime || 'application/octet-stream' }), e.name);
        const res = await gateway.request('box', 'POST', '/upload/files/content', { form: fd });
        const id = res?.entries?.[0]?.id;
        if (id) { db.prepare('UPDATE evidence SET box_file_id = ? WHERE id = ?').run(id, e.id); done++; }
      } catch (err) {
        log(`proof ${e.id} not copied to Box yet: ${err.message}`);
      }
    }
    return done;
  }

  return { sync };
}
