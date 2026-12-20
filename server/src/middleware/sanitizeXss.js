const PASSWORD_KEYS = new Set([
  'password',
  'currentPassword',
  'newPassword',
  'confirmPassword',
]);

const stripDangerousMarkup = (str) =>
  str
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/\bon\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/\bon\w+\s*=\s*[^\s>]+/gi, '');

const sanitizeValue = (value, key = '') => {
  if (PASSWORD_KEYS.has(key)) {
    return value;
  }
  if (typeof value === 'string') {
    return stripDangerousMarkup(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      clean[k] = sanitizeValue(v, k);
    }
    return clean;
  }
  return value;
};

export const sanitizeXss = (req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    for (const key of Object.keys(req.query)) {
      if (typeof req.query[key] === 'string') {
        req.query[key] = stripDangerousMarkup(req.query[key]);
      }
    }
  }
  next();
};
