function format(level, message, meta = {}) {
  return JSON.stringify({ timestamp: new Date().toISOString(), level, message, ...meta });
}

export const logger = {
  info: (msg, meta) => console.log(format('INFO', msg, meta)),
  warn: (msg, meta) => console.warn(format('WARN', msg, meta)),
  error: (msg, meta) => console.error(format('ERROR', msg, meta)),
};

