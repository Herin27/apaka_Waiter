import { ApiError } from './ApiError.js';

const COMMON = /^(demo|password|admin|welcome|qwerty|abc|test)[@#!_]?\d*[@#!]?$|^\d+$|^(.)\2+$/i;

export const assertStrongPassword = (password) => {
  const p = String(password || '').trim();
  if (p.length < 8 || COMMON.test(p)) {
    throw new ApiError(400, 'Choose a stronger password: at least 8 characters, not only numbers, and not like Demo@123.');
  }
};
