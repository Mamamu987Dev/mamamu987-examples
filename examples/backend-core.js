// Mamamu987 — code example from https://mamamu987.pages.dev
// Shared as a work sample. No credentials or secrets are included.

// Utilidades compartidas (Cloudflare Workers / Pages Functions y Node para tests).
const enc = new TextEncoder();

export const nowIso = () => new Date().toISOString();
export const uuid = () => crypto.randomUUID();

export function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}
export const isEmail = (v) => typeof v === 'string' && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
export const normalizeEmail = (v) => String(v || '').trim().toLowerCase();

function b64url(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function b64urlDecode(str) {
  const pad = str.length % 4 ? '='.repeat(4 - (str.length % 4)) : '';
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
export const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(text) {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}
async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
export async function hmacHex(secret, text) {
  const key = await hmacKey(secret);
  return toHex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

export function timingSafeEqual(a, b) {
  const aa = enc.encode(String(a)); const bb = enc.encode(String(b));
  let diff = aa.length ^ bb.length;
  const len = Math.max(aa.length, bb.length);
  for (let i = 0; i < len; i++) diff |= (aa[i % aa.length] || 0) ^ (bb[i % bb.length] || 0);
  return diff === 0;
}

// Contraseña admin: PBKDF2-SHA256 encadenado.
// OJO Cloudflare Workers: deriveBits rechaza PBKDF2 con más de 100000 iteraciones
// por llamada (NotSupportedError), aunque en Node/local funcione. Por eso el trabajo
// total (210000) se reparte en llamadas encadenadas de <=100000: la salida de una
// derivación es la contraseña de la siguiente, con la misma sal.
// Formato nuevo: pbkdf2c$iteraciones_totales$sal_b64url$hash_b64url
// Formato antiguo pbkdf2$... solo se puede verificar si iteraciones <= 100000;
// un hash antiguo con más iteraciones no es verificable en Workers y devuelve
// false (hay que regenerar el hash), nunca debe lanzar y tumbar el login con 500.
export const MAX_PBKDF2_ITERATIONS_PER_CALL = 100000;
const MAX_PBKDF2_TOTAL_ITERATIONS = 600000;

async function deriveChained(passwordBytes, salt, totalIterations) {
  let material = passwordBytes;
  let remaining = totalIterations;
  while (remaining > 0) {
    const chunk = Math.min(remaining, MAX_PBKDF2_ITERATIONS_PER_CALL);
    const key = await crypto.subtle.importKey('raw', material, 'PBKDF2', false, ['deriveBits']);
    material = new Uint8Array(
      await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: chunk }, key, 256),
    );
    remaining -= chunk;
  }
  return material;
}

export async function hashPassword(password, iterations = 210000) {
  if (!Number.isInteger(iterations) || iterations < 10000 || iterations > MAX_PBKDF2_TOTAL_ITERATIONS) {
    throw new Error('Iteraciones PBKDF2 fuera de rango.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const bits = await deriveChained(enc.encode(password), salt, iterations);
  return `pbkdf2c$${iterations}$${b64url(salt)}$${b64url(bits)}`;
}
export async function verifyPassword(password, stored) {
  try {
    if (!stored || typeof stored !== 'string') return false;
    const parts = stored.split('$');
    if (parts.length !== 4 || (parts[0] !== 'pbkdf2c' && parts[0] !== 'pbkdf2')) return false;
    const iterations = Number(parts[1]);
    if (!Number.isInteger(iterations) || iterations < 10000 || iterations > MAX_PBKDF2_TOTAL_ITERATIONS) return false;
    // Hash antiguo de una sola llamada por encima del límite de Workers: no verificable aquí.
    if (parts[0] === 'pbkdf2' && iterations > MAX_PBKDF2_ITERATIONS_PER_CALL) return false;
    const salt = b64urlDecode(parts[2]);
    if (!salt.length || salt.length > 64) return false;
    const bits = await deriveChained(enc.encode(password), salt, iterations);
    return timingSafeEqual(b64url(bits), parts[3]);
  } catch {
    return false; // un hash mal formado o no soportado jamás debe dar 500 en el login
  }
}

// Tokens firmados tipo JWT compacto (HS256) para sesión admin y acceso de cliente a un ticket.
export async function signToken(secret, payload, ttlSeconds) {
  const body = { ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds, iat: Math.floor(Date.now() / 1000) };
  const head = b64url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const data = b64url(enc.encode(JSON.stringify(body)));
  const key = await hmacKey(secret);
  const sig = b64url(await crypto.subtle.sign('HMAC', key, enc.encode(`${head}.${data}`)));
  return `${head}.${data}.${sig}`;
}
export async function verifyToken(secret, token) {
  if (!secret || !token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const key = await hmacKey(secret);
  let ok = false;
  try { ok = await crypto.subtle.verify('HMAC', key, b64urlDecode(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`)); } catch { return null; }
  if (!ok) return null;
  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1]))); } catch { return null; }
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
  return payload;
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin caracteres ambiguos
export function generateAccessCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const chars = [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}
export const normalizeAccessCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export async function accessCodeHash(secret, code) {
  return hmacHex(secret, `ticket-code:${normalizeAccessCode(code)}`);
}

export function validateReview(input) {
  const errors = [];
  const name = cleanText(input?.name, 60);
  const rating = Number(input?.rating);
  const service = cleanText(input?.service, 40);
  const text = cleanText(input?.text, 1200);
  if (name.length < 2) errors.push('Escribe tu nombre o alias (mínimo 2 caracteres).');
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.push('Elige una valoración de 1 a 5 estrellas.');
  if (!['bot', 'web', 'ambos', 'otro'].includes(service)) errors.push('Elige el tipo de servicio.');
  if (text.length < 10) errors.push('La reseña debe tener al menos 10 caracteres.');
  return { errors, value: { name, rating, service, text } };
}

export function validateTicket(input) {
  const errors = [];
  const name = cleanText(input?.name, 80);
  const email = normalizeEmail(input?.email);
  const subject = cleanText(input?.subject, 140);
  const category = cleanText(input?.category, 40);
  const message = cleanText(input?.message, 4000);
  if (name.length < 2) errors.push('Escribe tu nombre o alias.');
  if (!isEmail(email)) errors.push('Escribe un correo electrónico válido.');
  if (subject.length < 4) errors.push('Escribe un asunto (mínimo 4 caracteres).');
  if (!['bot', 'web', 'presupuesto', 'soporte', 'otro'].includes(category)) errors.push('Elige una categoría.');
  if (message.length < 10) errors.push('Describe tu caso con al menos 10 caracteres.');
  return { errors, value: { name, email, subject, category, message } };
}

export function validateProject(input) {
  const errors = [];
  const title = cleanText(input?.title, 120);
  const type = cleanText(input?.type, 10);
  const description = cleanText(input?.description, 1500);
  const imageUrl = cleanText(input?.image_url, 600);
  const linkUrl = cleanText(input?.link_url, 600);
  const tags = cleanText(input?.tags, 200);
  if (title.length < 2) errors.push('El proyecto necesita un título.');
  if (!['bot', 'web'].includes(type)) errors.push('El tipo debe ser bot o web.');
  if (description.length < 5) errors.push('Añade una descripción del proyecto.');
  for (const [label, url] of [['imagen', imageUrl], ['enlace', linkUrl]]) {
    if (url && !/^https:\/\//i.test(url) && !url.startsWith('/api/project-images/')) {
      errors.push(`La URL de ${label} debe empezar por https://`);
    }
  }
  return {
    errors,
    value: {
      title, type, description, tags,
      image_url: imageUrl || null, link_url: linkUrl || null,
      published: input?.published === false || input?.published === 0 ? 0 : 1,
      sort_order: Number.isFinite(Number(input?.sort_order)) ? Math.trunc(Number(input.sort_order)) : 0,
    },
  };
}

export const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export function validateImage(file) {
  if (!file || typeof file.arrayBuffer !== 'function') return 'No se ha recibido ningún archivo.';
  if (!IMAGE_TYPES[file.type]) return 'Formato no permitido. Usa JPG, PNG, WebP, GIF o AVIF.';
  if (!file.size || file.size > MAX_IMAGE_BYTES) return 'La imagen debe pesar como máximo 5 MB.';
  return null;
}

/* ---------- Tienda de liveries ERLC ---------- */
// Datos de pago de Manuel. El usuario de Roblox aún no lo sabemos: se configura
// con la variable ROBLOX_USERNAME (Pages → Settings → Variables) sin tocar
// código. Hasta entonces se muestra el placeholder y la web avisa de que hay
// que confirmarlo por Discord/ticket antes de pagar por Plus. NO inventar uno.
export const ROBLOX_USERNAME_PLACEHOLDER = 'PENDIENTE_USUARIO_ROBLOX';
export const DEFAULT_PAYMENT_EMAIL = 'payment-email@example.com';
export function paymentConfig(env = {}) {
  const robloxUsername = cleanText(env.ROBLOX_USERNAME, 40) || ROBLOX_USERNAME_PLACEHOLDER;
  return {
    robloxUsername,
    robloxUsernamePending: robloxUsername === ROBLOX_USERNAME_PLACEHOLDER,
    paymentEmail: isEmail(env.PAYMENT_EMAIL || '') ? normalizeEmail(env.PAYMENT_EMAIL) : DEFAULT_PAYMENT_EMAIL,
    discordUsername: 'Mamamu987',
  };
}

// Límites de ficheros guardados en D1 (trozos de 256 KB; fila D1 máx. 2 MB).
export const FILE_CHUNK_BYTES = 256 * 1024;
export const MAX_ZIP_BYTES = 10 * 1024 * 1024;
export const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;
export const MAX_PREVIEW_BYTES = 2 * 1024 * 1024;
// Adjuntar el zip al correo solo si es razonable para el proveedor; si no,
// el correo lleva el enlace privado de descarga (correo + código).
export const MAX_EMAIL_ATTACHMENT_BYTES = 7 * 1024 * 1024;

function parsePrice(value, { integer = false, max }) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || n > max) return undefined; // inválido
  return integer ? Math.trunc(n) : Math.round(n * 100) / 100;
}

export function validateLivery(input) {
  const errors = [];
  const name = cleanText(input?.name, 120);
  const description = cleanText(input?.description, 1500);
  const carModel = cleanText(input?.car_model, 120);
  const priceRobux = parsePrice(input?.price_robux, { integer: true, max: 10000000 });
  const priceEur = parsePrice(input?.price_eur, { max: 100000 });
  if (name.length < 2) errors.push('La livery necesita un nombre.');
  if (description.length < 5) errors.push('Añade una descripción de la livery.');
  if (priceRobux === undefined) errors.push('El precio en Robux debe ser un número entero válido.');
  if (priceEur === undefined) errors.push('El precio en euros debe ser un número válido.');
  if (!errors.length && !(priceRobux > 0) && !(priceEur > 0)) {
    errors.push('Pon un precio en Robux, en euros, o en ambos.');
  }
  return {
    errors,
    value: {
      name, description, car_model: carModel,
      price_robux: priceRobux > 0 ? priceRobux : null,
      price_eur: priceEur > 0 ? priceEur : null,
      published: input?.published === true || input?.published === 1 ? 1 : 0,
      sort_order: Number.isFinite(Number(input?.sort_order)) ? Math.trunc(Number(input.sort_order)) : 0,
    },
  };
}

export function validateLiveryOrder(input) {
  const errors = [];
  const email = normalizeEmail(input?.email);
  const robloxUsername = cleanText(input?.roblox_username, 40);
  const paymentMethod = cleanText(input?.payment_method, 20);
  if (!isEmail(email)) errors.push('Escribe un correo electrónico válido: ahí recibirás tu livery.');
  if (!['plus', 'giftcard'].includes(paymentMethod)) errors.push('Elige cómo has pagado: transferencia Plus o tarjeta regalo.');
  if (paymentMethod === 'plus' && robloxUsername.length < 3) {
    errors.push('Si pagas por Plus, escribe tu usuario de Roblox para poder comprobar la transferencia.');
  }
  if (robloxUsername && !/^[A-Za-z0-9_]{3,20}$/.test(robloxUsername)) {
    errors.push('El usuario de Roblox solo puede llevar letras, números y guiones bajos (3–20 caracteres).');
  }
  return { errors, value: { email, roblox_username: robloxUsername, payment_method: paymentMethod } };
}

// Validación de ficheros por tamaño, tipo declarado y firma (magic bytes),
// para que renombrar un ejecutable a .zip/.png no cuele.
export function validateZipFile(file, bytes) {
  if (!file || typeof file.arrayBuffer !== 'function') return 'No se ha recibido el archivo .zip de la livery.';
  if (!/\.zip$/i.test(file.name || '')) return 'El archivo de la livery debe ser un .zip (el que descargas de erlc-tools).';
  if (!file.size || file.size > MAX_ZIP_BYTES) return 'El .zip debe pesar como máximo 10 MB.';
  const b = bytes ? new Uint8Array(bytes) : null;
  if (b && !(b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07))) {
    return 'Ese archivo no parece un .zip válido.';
  }
  return null;
}
export function validateScreenshot(file, bytes) {
  if (!file || typeof file.arrayBuffer !== 'function') return 'Adjunta la captura de tu pago.';
  if (!IMAGE_TYPES[file.type]) return 'La captura debe ser una imagen JPG, PNG, WebP, GIF o AVIF.';
  if (!file.size || file.size > MAX_SCREENSHOT_BYTES) return 'La captura debe pesar como máximo 5 MB.';
  return validateImageMagic(file.type, bytes);
}
export function validatePreviewImage(file, bytes) {
  if (!file || typeof file.arrayBuffer !== 'function') return 'No se ha recibido la imagen de preview.';
  if (!IMAGE_TYPES[file.type]) return 'La preview debe ser una imagen JPG, PNG, WebP, GIF o AVIF.';
  if (!file.size || file.size > MAX_PREVIEW_BYTES) {
    return 'La preview debe pesar como máximo 2 MB (súbela en baja resolución: es solo para el visor 3D).';
  }
  return validateImageMagic(file.type, bytes);
}
function validateImageMagic(type, bytes) {
  if (!bytes) return null;
  const b = new Uint8Array(bytes);
  const starts = (...sig) => sig.every((v, i) => b[i] === v);
  const ok =
    (type === 'image/png' && starts(0x89, 0x50, 0x4e, 0x47)) ||
    (type === 'image/jpeg' && starts(0xff, 0xd8, 0xff)) ||
    (type === 'image/gif' && starts(0x47, 0x49, 0x46)) ||
    (type === 'image/webp' && starts(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45) ||
    (type === 'image/avif' && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70);
  return ok ? null : 'Esa imagen no parece válida para su formato.';
}

export function safeFilename(name, fallback = 'livery.zip') {
  const clean = String(name || '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
  return clean || fallback;
}
