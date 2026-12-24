// Line icons on a 24 x 24 grid, drawn by hand and shared by the share dialog, Contact and the
// play, pause and photo buttons. Colour and stroke come from the CSS around them.
const linkedin = '<path d="M7 10v7M7 7v.01M11 17v-7M11 13.5c0-2 1-3.5 3-3.5s3 1.3 3 3.5V17" />';

export const glyphs = {
  email: '<rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" />',
  whatsapp: '<path d="M4 20l1.3-3.9A8 8 0 1 1 8.2 19z" /><path d="M9.2 8.6c.3 2.6 2.4 4.9 5.2 5.6l1.1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6z" fill="currentColor" stroke="none" />',
  linkedin,
  linkedinFramed: `<rect x="3" y="3" width="18" height="18" rx="3" />${linkedin}`, // Contact, next to icons with an outline
  card: '<rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8.5" cy="10.2" r="1.7" /><path d="M5.8 15.6c.4-1.6 1.4-2.4 2.7-2.4s2.3.8 2.7 2.4M14 10h4M14 14h4" />',
  share: '<path d="M12 15V4M8 8l4-4 4 4" /><path d="M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />',
  file: '<path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M12 11v6M9.5 14.5 12 17l2.5-2.5" />',
  pause: '<path d="M8 5v14M16 5v14" />',
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor" />',
  prev: '<path d="M15 5l-7 7 7 7" />',
  next: '<path d="M9 5l7 7-7 7" />',
};
