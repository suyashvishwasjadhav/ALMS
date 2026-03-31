/**
 * Strip common Markdown-like syntax so chat/summary UIs show plain text with bullets.
 */
export function stripMarkdownLikeToPlain(text) {
  if (!text) return '';
  let s = String(text).replace(/\r\n/g, '\n');
  s = s.replace(/```\w*\n?/g, '');
  s = s.replace(/```/g, '');
  s = s.replace(/^#{1,6}\s+/gm, '');
  s = s.replace(/`([^`]+)`/g, '$1');
  for (let i = 0; i < 6; i += 1) {
    const prev = s;
    s = s.replace(/\*\*([^*]+)\*\*/g, '$1');
    s = s.replace(/__([^_]+)__/g, '$1');
    if (s === prev) break;
  }
  s = s.replace(/^(\s*)[\*\-]\s+/gm, '$1• ');
  s = s.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '$1');
  s = s.replace(/\n{3,}/g, '\n\n');
  return s.trim();
}
