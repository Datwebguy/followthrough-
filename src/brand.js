// The logo: a black tile with a white bent arrow and an orange point.
const MARK = '<svg viewBox="0 0 200 200"><rect width="200" height="200" fill="#0a0a0a" rx="52"/><path fill="#fff" d="m232.49 112.49l-48 48a12 12 0 0 1-17-17L195 116h-67a84.09 84.09 0 0 0-84 84a12 12 0 0 1-24 0A108.12 108.12 0 0 1 128 92h67l-27.49-27.52a12 12 0 0 1 17-17l48 48a12 12 0 0 1-.02 17.01" transform="matrix(.5 0 0 .5 36 36)"/><circle cx="150" cy="150" r="12" fill="#ff5a1f"/></svg>';
export const mark = (size = 28) => MARK.replace('<svg', `<svg width="${size}" height="${size}" aria-hidden="true"`);
export const logo = (size = 28) => `<span class="logo">${mark(size)}<span class="wm">followthrough</span></span>`;
export const favicon = MARK.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
