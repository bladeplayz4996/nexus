const sections = new Set(['general','messaging','commands','engagement','roles','moderation','social','utilities','economy']);

export function normalizeDashboardState(body = {}) {
  const guildId = body.guildId == null || body.guildId === '' ? null : String(body.guildId);
  const section = String(body.section || 'general');
  const page = body.page === undefined ? 'Main' : String(body.page);
  const sidebarCollapsed = Boolean(body.sidebarCollapsed);
  if (guildId && !/^\d{17,20}$/.test(guildId)) throw new Error('Invalid server ID.');
  if (!sections.has(section) || page.length > 80 || !page.trim()) throw new Error('Invalid dashboard location.');
  return { guildId, section, page, sidebarCollapsed };
}
