export const logger = { info:(...a)=>console.info('[NEXUS]',...a), warn:(...a)=>console.warn('[NEXUS]',...a), error:(...a)=>console.error('[NEXUS]',...a) };
export function reportError(error, context='unknown') { logger.error(context, error?.stack || error); }
