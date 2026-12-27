// Mamamu987 — code example from https://mamamu987.pages.dev
// Shared as a work sample. No credentials or secrets are included.

/* Mamamu987 — tienda de liveries ERLC: catálogo, visor 3D, compra y pedidos.
 *
 * Visor 3D: WebGL propio (sin CDN, la CSP del sitio es script-src 'self').
 * Coche genérico low-poly construido por código con la textura de preview
 * (baja resolución) aplicada a la carrocería.
 *
 * Anti-copia (disuasión, NO garantía): marca de agua visible, preview en baja
 * resolución, sin clic derecho ni arrastre de imagen, y el visor se pone en
 * negro al perder el foco/visibilidad o al pulsar teclas de captura que el
 * navegador deja detectar (PrintScreen, Ctrl/Meta+Mayús+S…). Ninguna web
 * puede impedir al 100% una captura: siempre queda la foto con el móvil u
 * otras herramientas del sistema. Por eso la preview es pequeña y con marca:
 * aunque la copien, no sirve como textura final.
 */
(function () {
  'use strict';
  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => [...(c || document).querySelectorAll(s)];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDateTime = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };
  async function api(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (!(options.body instanceof FormData)) headers['content-type'] = 'application/json';
    const res = await fetch(path, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Algo ha fallado. Inténtalo de nuevo.');
    return data;
  }
  function setNote(el, text, ok) {
    if (!el) return;
    el.textContent = text || '';
    el.className = 'form-note' + (text ? (ok ? ' ok' : ' error') : '');
  }

  /* Tema claro/oscuro (mismo comportamiento que la portada) */
  const themeBtn = $('#themeToggle');
  if (themeBtn) themeBtn.addEventListener('click', () => {
    const root = document.documentElement;
    const current = root.dataset.theme
      || (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
    const next = current === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    try { localStorage.setItem('mamamu-theme', next); } catch (e) { /* ok */ }
  });
  const revealEls = $$('.reveal');
  if ('IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); }
    }, { threshold: .12 });
    revealEls.forEach((el) => io.observe(el));
  } else revealEls.forEach((el) => el.classList.add('is-visible'));

  /* ---------- Catálogo y datos de pago ---------- */
  let liveries = [];
  let payment = null;
  const priceText = (l) => [
    l.price_robux ? `${Number(l.price_robux).toLocaleString('es-ES')} Robux` : null,
    l.price_eur ? `${Number(l.price_eur).toLocaleString('es-ES', { minimumFractionDigits: 2 })} €` : null,
  ].filter(Boolean).join(' · ') || 'Precio a consultar';

  function renderLiveries() {
    const grid = $('#liveriesGrid');
    const empty = $('#liveriesEmpty');
    if (!grid) return;
    grid.innerHTML = liveries.map((l) => `
      <article class="project-card" data-livery="${esc(l.id)}">
        <div class="project-media livery-media">${l.preview_url
          ? `<img src="${esc(l.preview_url)}" alt="Preview de la livery ${esc(l.name)}" loading="lazy" draggable="false">`
          : '🚗'}<span class="livery-media-watermark" aria-hidden="true">Mamamu987</span></div>
        <div class="project-body">
          <p class="project-type">🚗 Livery ERLC${l.car_model ? ` · ${esc(l.car_model)}` : ''}</p>
          <h3>${esc(l.name)}</h3>
          <p>${esc(l.description)}</p>
          <p class="livery-price">${esc(priceText(l))}</p>
          <div class="thread-actions">
            <button type="button" class="btn btn-ghost btn-small" data-action="view3d">🧊 Ver en 3D</button>
            <button type="button" class="btn btn-primary btn-small" data-action="buy">Comprar</button>
          </div>
        </div>
      </article>`).join('');
    if (empty) empty.hidden = liveries.length > 0;
    $$('[data-livery]', grid).forEach((card) => {
      const livery = liveries.find((l) => l.id === card.dataset.livery);
      $('[data-action="view3d"]', card).addEventListener('click', () => openViewer(livery));
      $('[data-action="buy"]', card).addEventListener('click', () => openBuy(livery));
      card.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  async function loadShop() {
    try {
      const data = await api('/api/public/liveries');
      liveries = data.liveries || [];
      payment = data.payment || null;
    } catch (e) {
      liveries = [];
    }
    renderLiveries();
    if (payment) {
      const user = payment.robloxUsernamePending ? 'pendiente de confirmar' : payment.robloxUsername;
      for (const id of ['#robloxUserPlus', '#buyRobloxUser']) {
        const el = $(id); if (el) el.textContent = user;
      }
      for (const id of ['#paymentEmailGift', '#buyPaymentEmail']) {
        const el = $(id); if (el) el.textContent = payment.paymentEmail;
      }
      const note = $('#paymentPendingNote');
      if (note) note.hidden = !payment.robloxUsernamePending;
    }
  }

  /* ---------- Visor 3D (WebGL) ---------- */
  const viewerModal = $('#viewerModal');
  const viewerWrap = $('#viewerWrap');
  const viewerCanvas = $('#viewerCanvas');
  const viewerBlackout = $('#viewerBlackout');
  let viewerLivery = null;
  let gl = null;
  let glProgram = null;
  let texturedMesh = null;
  let plainMesh = null;
  let texture = null;
  let yaw = 0.7; let pitch = 0.32; let dragging = false; let lastX = 0; let lastY = 0;
  let lastInteract = 0; let rafId = null; let blackoutTimer = null;

  // Marca de agua repetida sobre el visor.
  const watermark = $('.viewer-watermark', viewerWrap || document);
  if (watermark) {
    watermark.innerHTML = Array.from({ length: 24 }, () => '<span>Mamamu987</span>').join('');
  }
  function setBlackout(on) {
    if (viewerBlackout) viewerBlackout.hidden = !on;
    if (viewerCanvas) viewerCanvas.style.visibility = on ? 'hidden' : 'visible';
  }
  function flashBlackout() {
    setBlackout(true);
    clearTimeout(blackoutTimer);
    blackoutTimer = setTimeout(() => { if (!document.hidden && document.hasFocus()) setBlackout(false); }, 1600);
  }
  if (viewerWrap) {
    viewerWrap.addEventListener('contextmenu', (e) => e.preventDefault());
    viewerWrap.addEventListener('dragstart', (e) => e.preventDefault());
    viewerWrap.addEventListener('pointerdown', (e) => {
      dragging = true; lastX = e.clientX; lastY = e.clientY; lastInteract = Date.now();
      viewerWrap.setPointerCapture?.(e.pointerId);
    });
    viewerWrap.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      yaw += (e.clientX - lastX) * 0.01;
      pitch = Math.max(-0.15, Math.min(1.1, pitch + (e.clientY - lastY) * 0.008));
      lastX = e.clientX; lastY = e.clientY; lastInteract = Date.now();
    });
    const stop = () => { dragging = false; lastInteract = Date.now(); };
    viewerWrap.addEventListener('pointerup', stop);
    viewerWrap.addEventListener('pointercancel', stop);
  }
  document.addEventListener('visibilitychange', () => {
    if (!viewerModal || viewerModal.hidden) return;
    setBlackout(document.hidden);
  });
  window.addEventListener('blur', () => { if (viewerModal && !viewerModal.hidden) setBlackout(true); });
  window.addEventListener('focus', () => { if (viewerModal && !viewerModal.hidden && !document.hidden) setBlackout(false); });
  document.addEventListener('keydown', (e) => {
    if (!viewerModal || viewerModal.hidden) return;
    const captureKey = e.key === 'PrintScreen'
      || ((e.ctrlKey || e.metaKey) && e.shiftKey && ['s', 'S', '3', '4', '5'].includes(e.key));
    if (captureKey) flashBlackout();
    if (e.key === 'Escape') closeViewer();
  });

  function buildCarGeometry() {
    // Cada vértice: x,y,z, u,v, r,g,b, sombra. Dos mallas: con textura y lisa.
    const textured = [];
    const plain = [];
    const push = (arr, v) => arr.push(...v);
    function quad(arr, a, b, c, d, uv, color, shade) {
      // a-b-c, a-c-d
      const verts = [a, b, c, a, c, d];
      const uvs = [uv[0], uv[1], uv[2], uv[3], uv[4], uv[5], uv[0], uv[1], uv[4], uv[5], uv[6], uv[7]];
      verts.forEach((v, i) => push(arr, [...v, uvs[i * 2], uvs[i * 2 + 1], ...color, shade]));
    }
    function box(arr, cx, cy, cz, w, h, d, color, texturedBox) {
      const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2;
      const full = [0, 0, 1, 0, 1, 1, 0, 1];
      const fullFlip = [1, 0, 0, 0, 0, 1, 1, 1];
      // +x (lado derecho), -x (izquierdo, espejado para que el texto no se lea al revés)
      quad(arr, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], texturedBox ? full : full, color, 0.92);
      quad(arr, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], texturedBox ? fullFlip : full, color, 0.78);
      // +y techo/capó, -y bajos
      quad(arr, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], full, color, 1.0);
      quad(arr, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], full, color, 0.45);
      // +z frontal, -z trasera
      quad(arr, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], texturedBox ? full : full, color, 0.85);
      quad(arr, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], texturedBox ? fullFlip : full, color, 0.7);
    }
    function wheel(cx, cy, cz) {
      const r = 0.34, w = 0.24, seg = 14, color = [0.08, 0.08, 0.1];
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
        const p = (a, x) => [x, cy + Math.sin(a) * r, cz + Math.cos(a) * r];
        quad(plain, p(a0, cx - w / 2), p(a0, cx + w / 2), p(a1, cx + w / 2), p(a1, cx - w / 2),
          [0, 0, 1, 0, 1, 1, 0, 1], color, 0.55 + 0.35 * Math.max(0, Math.sin(a0)));
      }
      // tapacubos
      const hub = [0.75, 0.78, 0.85];
      for (const x of [cx - w / 2 - 0.01, cx + w / 2 + 0.01]) {
        for (let i = 0; i < seg; i++) {
          const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
          quad(plain, [x, cy, cz],
            [x, cy + Math.sin(a0) * r * 0.45, cz + Math.cos(a0) * r * 0.45],
            [x, cy + Math.sin(a1) * r * 0.45, cz + Math.cos(a1) * r * 0.45],
            [x, cy, cz], [0, 0, 1, 0, 1, 1, 0, 1], hub, 0.9);
        }
      }
    }
    const white = [1, 1, 1];
    // Carrocería con la textura de la livery
    box(textured, 0, 0.58, 0, 1.82, 0.58, 4.3, white, true);          // cuerpo principal
    box(textured, 0, 0.92, 1.55, 1.7, 0.16, 1.1, white, true);        // capó
    // Cabina (cristales) y detalles lisos
    box(plain, 0, 1.12, -0.25, 1.62, 0.52, 2.1, [0.1, 0.13, 0.22], false);
    box(plain, 0, 1.4, -0.25, 1.66, 0.07, 2.16, [0.16, 0.18, 0.28], false); // techo
    box(plain, 0, 0.34, 2.18, 1.86, 0.3, 0.14, [0.12, 0.12, 0.16], false); // paragolpes delantero
    box(plain, 0, 0.34, -2.18, 1.86, 0.3, 0.14, [0.12, 0.12, 0.16], false);
    box(plain, -0.62, 0.68, 2.16, 0.42, 0.14, 0.05, [1, 0.95, 0.7], false); // faros
    box(plain, 0.62, 0.68, 2.16, 0.42, 0.14, 0.05, [1, 0.95, 0.7], false);
    box(plain, -0.62, 0.7, -2.16, 0.42, 0.12, 0.05, [0.85, 0.15, 0.2], false); // pilotos
    box(plain, 0.62, 0.7, -2.16, 0.42, 0.12, 0.05, [0.85, 0.15, 0.2], false);
    box(plain, 0, 1.06, -2.05, 1.7, 0.06, 0.34, [0.12, 0.12, 0.16], false); // alerón
    box(plain, -0.7, 0.92, -2.05, 0.08, 0.24, 0.08, [0.12, 0.12, 0.16], false);
    box(plain, 0.7, 0.92, -2.05, 0.08, 0.24, 0.08, [0.12, 0.12, 0.16], false);
    wheel(-0.86, 0.34, 1.42); wheel(0.86, 0.34, 1.42);
    wheel(-0.86, 0.34, -1.42); wheel(0.86, 0.34, -1.42);
    return { textured: new Float32Array(textured), plain: new Float32Array(plain) };
  }

  function initGl() {
    if (gl) return true;
    gl = viewerCanvas.getContext('webgl', { preserveDrawingBuffer: false, antialias: true });
    if (!gl) return false;
    const vs = `
      attribute vec3 aPos; attribute vec2 aUv; attribute vec3 aColor; attribute float aShade;
      uniform mat4 uMvp; varying vec2 vUv; varying vec3 vColor; varying float vShade;
      void main(){ gl_Position = uMvp * vec4(aPos, 1.0); vUv = aUv; vColor = aColor; vShade = aShade; }`;
    const fs = `
      precision mediump float;
      uniform sampler2D uTex; uniform float uUseTex;
      varying vec2 vUv; varying vec3 vColor; varying float vShade;
      void main(){
        vec3 base = uUseTex > 0.5 ? texture2D(uTex, vUv).rgb : vColor;
        gl_FragColor = vec4(base * vShade, 1.0);
      }`;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      return sh;
    };
    glProgram = gl.createProgram();
    gl.attachShader(glProgram, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(glProgram, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(glProgram);
    gl.useProgram(glProgram);
    gl.enable(gl.DEPTH_TEST);
    const geo = buildCarGeometry();
    const makeMesh = (data) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return { buf, count: data.length / 9 };
    };
    texturedMesh = makeMesh(geo.textured);
    plainMesh = makeMesh(geo.plain);
    texture = gl.createTexture();
    return true;
  }

  function setTextureFromImage(img) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  function fallbackTexture(name) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#7c6cff'); grad.addColorStop(0.55, '#4cc9f0'); grad.addColorStop(1, '#f15bb5');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.font = 'bold 44px Arial'; ctx.textAlign = 'center';
    ctx.fillText(String(name || 'Mamamu987').slice(0, 22), 256, 128);
    ctx.font = 'bold 26px Arial';
    ctx.fillText('Mamamu987', 256, 172);
    return c;
  }

  function mvpMatrix() {
    const aspect = viewerCanvas.width / viewerCanvas.height;
    const f = 1 / Math.tan((42 * Math.PI / 180) / 2);
    const near = 0.1, far = 50;
    const proj = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // modelo: rotY(yaw) * rotX(pitch), cámara a distancia 7.2 y coche centrado en y≈0.7
    const model = [
      cy, sp * sy, -cp * sy, 0,
      0, cp, sp, 0,
      sy, -sp * cy, cp * cy, 0,
      0, -0.7, -7.2, 1,
    ];
    const out = new Array(16).fill(0);
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 4; row++) {
        let sum = 0;
        for (let k = 0; k < 4; k++) sum += proj[k * 4 + row] * model[col * 4 + k];
        out[col * 4 + row] = sum;
      }
    }
    return new Float32Array(out);
  }

  function drawViewer() {
    if (!gl || !viewerModal || viewerModal.hidden) return;
    if (!reduced && !dragging && Date.now() - lastInteract > 2500) yaw += 0.006;
    gl.viewport(0, 0, viewerCanvas.width, viewerCanvas.height);
    gl.clearColor(0.05, 0.06, 0.12, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(gl.getUniformLocation(glProgram, 'uMvp'), false, mvpMatrix());
    const stride = 9 * 4;
    const bind = (mesh, useTex) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
      const loc = (name, size, offset) => {
        const l = gl.getAttribLocation(glProgram, name);
        gl.enableVertexAttribArray(l);
        gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, offset);
      };
      loc('aPos', 3, 0); loc('aUv', 2, 12); loc('aColor', 3, 20); loc('aShade', 1, 32);
      gl.uniform1f(gl.getUniformLocation(glProgram, 'uUseTex'), useTex);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    };
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(gl.getUniformLocation(glProgram, 'uTex'), 0);
    bind(texturedMesh, 1);
    bind(plainMesh, 0);
    rafId = requestAnimationFrame(drawViewer);
  }

  function openViewer(livery) {
    viewerLivery = livery;
    $('#viewerTitle').textContent = `🧊 ${livery.name}${livery.car_model ? ` · ${livery.car_model}` : ''}`;
    viewerModal.hidden = false;
    setBlackout(false);
    document.body.style.overflow = 'hidden';
    if (!initGl()) {
      $('#viewerTitle').textContent = 'Tu navegador no soporta WebGL para la vista 3D.';
      return;
    }
    // Textura de preview en baja resolución (la que sirve la API).
    setTextureFromImage(fallbackTexture(livery.name));
    if (livery.preview_url) {
      const img = new Image();
      img.onload = () => { if (viewerLivery === livery && gl) setTextureFromImage(img); };
      img.src = livery.preview_url;
    }
    cancelAnimationFrame(rafId);
    lastInteract = Date.now();
    drawViewer();
  }
  function closeViewer() {
    if (!viewerModal) return;
    viewerModal.hidden = true;
    document.body.style.overflow = '';
    cancelAnimationFrame(rafId);
  }
  const viewerCloseBtn = $('#viewerCloseBtn');
  if (viewerCloseBtn) viewerCloseBtn.addEventListener('click', closeViewer);
  const viewerBuyBtn = $('#viewerBuyBtn');
  if (viewerBuyBtn) viewerBuyBtn.addEventListener('click', () => {
    const livery = viewerLivery;
    closeViewer();
    if (livery) openBuy(livery);
  });
  if (viewerModal) viewerModal.addEventListener('click', (e) => { if (e.target === viewerModal) closeViewer(); });

  /* ---------- Compra ---------- */
  const buyModal = $('#buyModal');
  let buyLivery = null;
  function openBuy(livery) {
    buyLivery = livery;
    $('#buyTitle').textContent = `Comprar: ${livery.name}`;
    $('#buyPrice').textContent = `Precio: ${priceText(livery)}${livery.car_model ? ` · Coche: ${livery.car_model}` : ''}`;
    const form = $('#buyForm');
    form.reset();
    form.elements.livery_id.value = livery.id;
    $('#buyCodeBox').hidden = true;
    setNote($('#buyNote'), '', true);
    syncPaymentMethod();
    buyModal.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeBuy() {
    buyModal.hidden = true;
    document.body.style.overflow = '';
  }
  function syncPaymentMethod() {
    const method = $('#buyPaymentMethod')?.value;
    const field = $('#buyRobloxField');
    if (field) field.style.display = method === 'plus' ? '' : 'none';
  }
  const methodSelect = $('#buyPaymentMethod');
  if (methodSelect) methodSelect.addEventListener('change', syncPaymentMethod);
  const buyCloseBtn = $('#buyCloseBtn');
  if (buyCloseBtn) buyCloseBtn.addEventListener('click', closeBuy);
  if (buyModal) buyModal.addEventListener('click', (e) => { if (e.target === buyModal) closeBuy(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && buyModal && !buyModal.hidden) closeBuy();
  });

  const buyForm = $('#buyForm');
  if (buyForm) buyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const note = $('#buyNote');
    const fd = new FormData(buyForm);
    if (fd.get('payment_method') === 'plus' && !String(fd.get('roblox_username') || '').trim()) {
      setNote(note, 'Escribe tu usuario de Roblox para poder comprobar la transferencia Plus.', false);
      return;
    }
    const btn = buyForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const data = await api('/api/livery-orders', { method: 'POST', body: fd });
      setNote(note, `✅ ${data.message}`, true);
      $('#buyCodeBox').hidden = false;
      $('#buyCodeValue').textContent = data.accessCode;
      orderSession = { id: data.orderId, token: data.token };
      try { sessionStorage.setItem('mamamu-order', JSON.stringify(orderSession)); } catch (err) { /* ok */ }
      buyForm.querySelectorAll('input,select,button[type="submit"]').forEach((el) => { el.disabled = true; });
      refreshOrder().catch(() => {});
    } catch (err) {
      setNote(note, err.message, false);
    } finally { btn.disabled = false; }
  });
  const buyCopyCodeBtn = $('#buyCopyCodeBtn');
  if (buyCopyCodeBtn) buyCopyCodeBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('#buyCodeValue')?.textContent || '');
      setNote($('#buyNote'), '✅ Código copiado. Guárdalo en un sitio seguro.', true);
    } catch (err) {
      setNote($('#buyNote'), 'No se pudo copiar; apunta el código a mano.', false);
    }
  });

  /* ---------- Mi pedido ---------- */
  let orderSession = null;
  try {
    const saved = sessionStorage.getItem('mamamu-order');
    if (saved) orderSession = JSON.parse(saved);
  } catch (e) { /* ok */ }
  const ORDER_STATUS = {
    pending: ['⏳ En revisión', 'status-pending'],
    approved: ['✅ Aprobado y entregado', 'status-open'],
    rejected: ['⚠️ Necesita revisión', 'status-closed'],
  };
  function renderOrder(order) {
    const box = $('#orderThread');
    if (!box) return;
    box.hidden = false;
    $('#orderTitle').textContent = `🚗 ${order.livery_name}`;
    $('#orderMeta').textContent = `${order.email} · pago: ${order.payment_method === 'plus' ? 'transferencia Plus' : 'tarjeta regalo'}`
      + `${order.roblox_username ? ` · Roblox: ${order.roblox_username}` : ''} · ${fmtDateTime(order.created_at)}`;
    const [label, cls] = ORDER_STATUS[order.status] || [order.status, 'status-pending'];
    const pill = $('#orderStatus');
    pill.textContent = label;
    pill.className = `status-pill ${cls}`;
    const reason = $('#orderRejectReason');
    if (order.status === 'rejected' && order.reject_reason) {
      reason.hidden = false;
      reason.textContent = `Motivo de Mamamu987: ${order.reject_reason} — Puedes responder abajo y lo reviso de nuevo.`;
    } else reason.hidden = true;
    $('#orderDownloadBtn').hidden = !order.can_download;
    $('#orderMessages').innerHTML = (order.messages || []).map((m) => `
      <div class="bubble ${m.sender === 'admin' ? 'bubble-admin' : 'bubble-customer'}">
        <div class="bubble-meta">${m.sender === 'admin' ? 'Mamamu987' : 'Tú'} · ${fmtDateTime(m.created_at)}</div>
        <p>${esc(m.body)}</p>
      </div>`).join('') || '<p class="form-hint">Aún no hay mensajes en este pedido.</p>';
    const log = $('#orderMessages');
    log.scrollTop = log.scrollHeight;
  }
  async function refreshOrder() {
    if (!orderSession) return;
    const data = await api(`/api/livery-orders/${orderSession.id}`, {
      headers: { authorization: `Bearer ${orderSession.token}` },
    });
    renderOrder(data.order);
  }
  const accessForm = $('#orderAccessForm');
  if (accessForm) accessForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const note = $('#orderAccessNote');
    const fd = new FormData(accessForm);
    const btn = accessForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const data = await api('/api/livery-orders/access', {
        method: 'POST',
        body: JSON.stringify({ email: fd.get('email'), code: fd.get('code') }),
      });
      orderSession = { id: data.order.id, token: data.token };
      try { sessionStorage.setItem('mamamu-order', JSON.stringify(orderSession)); } catch (err) { /* ok */ }
      setNote(note, '✅ Pedido encontrado. Aquí tienes su estado 👇', true);
      renderOrder(data.order);
      $('#orderThread')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    } catch (err) {
      setNote(note, err.message, false);
    } finally { btn.disabled = false; }
  });
  const replyForm = $('#orderReplyForm');
  if (replyForm) replyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const note = $('#orderReplyNote');
    if (!orderSession) { setNote(note, 'Accede primero con tu correo y código.', false); return; }
    const fd = new FormData(replyForm);
    const btn = replyForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await api(`/api/livery-orders/${orderSession.id}/messages`, {
        method: 'POST',
        headers: { authorization: `Bearer ${orderSession.token}` },
        body: JSON.stringify({ message: fd.get('message') }),
      });
      replyForm.reset();
      setNote(note, '✅ Respuesta enviada. Mamamu987 recibirá una notificación.', true);
      await refreshOrder();
    } catch (err) {
      setNote(note, err.message, false);
    } finally { btn.disabled = false; }
  });
  const refreshBtn = $('#orderRefreshBtn');
  if (refreshBtn) refreshBtn.addEventListener('click', () =>
    refreshOrder().then(() => setNote($('#orderReplyNote'), 'Actualizado.', true))
      .catch((err) => setNote($('#orderReplyNote'), err.message, false)));
  const downloadBtn = $('#orderDownloadBtn');
  if (downloadBtn) downloadBtn.addEventListener('click', async () => {
    if (!orderSession) return;
    downloadBtn.disabled = true;
    try {
      const res = await fetch(`/api/livery-orders/${orderSession.id}/download`, {
        headers: { authorization: `Bearer ${orderSession.token}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'No se pudo descargar todavía.');
      }
      const blob = await res.blob();
      const name = (res.headers.get('content-disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'livery.zip';
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      setNote($('#orderReplyNote'), '⬇️ Descargando tu .zip…', true);
    } catch (err) {
      setNote($('#orderReplyNote'), err.message, false);
    } finally { downloadBtn.disabled = false; }
  });

  const copyUserBtn = $('#copyUserBtn');
  if (copyUserBtn) copyUserBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText('Mamamu987');
      setNote($('#copyUserNote'), '✅ Usuario copiado: Mamamu987', true);
    } catch (e) {
      setNote($('#copyUserNote'), 'No se pudo copiar; mi usuario es Mamamu987.', false);
    }
  });

  loadShop();
  if (orderSession) refreshOrder().catch(() => {});
})();
