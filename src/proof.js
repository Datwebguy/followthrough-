import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomToken } from './util.js';

export const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = /^(image\/(png|jpeg|gif|webp|heic|heif)|application\/pdf|text\/plain|message\/rfc822|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/;

export const safeName = (name) => (String(name || 'proof').replace(/[^\w. ()-]/g, '_').replace(/^\.+/, '').slice(0, 120) || 'proof');

// Saves an uploaded file on the Sprite's disk, under the case's own folder.
export async function saveProof(uploadsDir, caseId, file) {
  if (file.size > MAX_BYTES) throw new Error('the file is larger than 10 MB');
  const mime = file.type || 'application/octet-stream';
  if (!ALLOWED.test(mime)) throw new Error('that type of file is not accepted');
  const name = safeName(file.name);
  const dir = join(uploadsDir, String(caseId));
  await mkdir(dir, { recursive: true });
  const local_path = join(dir, `${randomToken(9)}-${name}`);
  await writeFile(local_path, Buffer.from(await file.arrayBuffer()));
  return { name, local_path, size: file.size, mime };
}
