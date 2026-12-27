// Mamamu987 — code example from https://mamamu987.pages.dev
// Shared as a work sample. No credentials or secrets are included.

/* Mamamu987 — interactividad de la web pública */
(function () {
  'use strict';
  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => [...(c || document).querySelectorAll(s)];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  const fmtDateTime = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };
  async function api(path, options = {}) {
    const res = await fetch(path, {
      headers: { 'content-type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Algo ha fallado. Inténtalo de nuevo.');
    return data;
  }
  function setNote(el, text, ok) {
    if (!el) return;
    el.textContent = text || '';
    el.className = 'form-note' + (text ? (ok ? ' ok' : ' error') : '');
  }

  /* Tema claro/oscuro */
  const themeBtn = $('#themeToggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const root = document.documentElement;
      const current = root.dataset.theme
        || (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
      const next = current === 'light' ? 'dark' : 'light';
      root.dataset.theme = next;
      try { localStorage.setItem('mamamu-theme', next); } catch (e) { /* sin almacenamiento */ }
    });
  }

  /* Partículas interactivas */
  const canvas = $('#particles');
  if (canvas && !reduced) {
    const ctx = canvas.getContext('2d');
    let w, h, points = [], mouse = { x: -999, y: -999 };
    const COLORS = ['124,108,255', '76,201,240', '241,91,181'];
    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
      const count = Math.min(90, Math.floor((w * h) / 22000));
      points = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35,
        r: Math.random() * 2 + .8, c: COLORS[Math.floor(Math.random() * COLORS.length)],
      }));
    }
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
    (function draw() {
      ctx.clearRect(0, 0, w, h);
      for (const p of points) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
        const dx = p.x - mouse.x, dy = p.y - mouse.y, dist = Math.hypot(dx, dy);
        if (dist < 130 && dist > 0) { p.x += (dx / dist) * .7; p.y += (dy / dist) * .7; }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.c},.75)`;
        ctx.fill();
      }
      for (let i = 0; i < points.length; i++) {
        for (let j = i + 1; j < points.length; j++) {
          const a = points[i], b = points[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 115) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = `rgba(124,108,255,${(1 - d / 115) * .22})`;
            ctx.stroke();
          }
        }
      }
      requestAnimationFrame(draw);
    })();
  }

  /* Aparición al hacer scroll */
  const revealEls = $$('.reveal');
  if ('IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); }
    }, { threshold: .12 });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  /* Botones magnéticos + tilt 3D + brillo en tarjetas */
  if (!reduced && window.matchMedia('(pointer: fine)').matches) {
    $$('.magnetic').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .18}px, ${(e.clientY - r.top - r.height / 2) * .28}px)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
    const card = $('#discordCard');
    if (card) {
      const wrap = card.parentElement;
      wrap.addEventListener('pointermove', (e) => {
        const r = wrap.getBoundingClientRect();
        const rx = ((e.clientY - r.top) / r.height - .5) * -9;
        const ry = ((e.clientX - r.left) / r.width - .5) * 11;
        card.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
      });
      wrap.addEventListener('pointerleave', () => { card.style.transform = ''; });
    }
    $$('.bento-card').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--mx', `${e.clientX - r.left}px`);
        el.style.setProperty('--my', `${e.clientY - r.top}px`);
      });
    });
  }

  /* Chat de Discord animado en bucle */
  const chat = $('#discordChat');
  const typing = $('#discordTyping');
  const SCRIPT = [
    { who: 'user', name: 'Lucía', text: '¡Hola! Acabo de entrar al servidor 👋' },
    { who: 'bot', name: 'MamamuBot', text: '¡Bienvenida, Lucía! 🎉', embed: '<strong>🎉 Nuevo miembro</strong><br>Ya somos una comunidad más grande. Pásate por #normas y elige tus roles.' },
    { who: 'user2', name: 'Diego', text: '/nivel' },
    { who: 'bot', name: 'MamamuBot', text: '', embed: '<strong>⭐ Nivel de Diego</strong><br>Nivel 12 · 3.450 XP<br>▰▰▰▰▰▰▰▰▱▱ 80% para el nivel 13' },
    { who: 'user', name: 'Lucía', text: '¿Y si necesito ayuda con algo?' },
    { who: 'bot', name: 'MamamuBot', text: 'Abre un ticket con un clic y el equipo te atiende en privado 🎟️' },
  ];
  function msgHtml(m) {
    const initial = esc(m.name.charAt(0).toUpperCase());
    const tag = m.who === 'bot' ? '<span class="bot-tag">BOT</span>' : '';
    const embed = m.embed ? `<div class="msg-embed">${m.embed}</div>` : '';
    return `<div class="msg"><div class="avatar ${m.who}" aria-hidden="true">${initial}</div>
      <div><div class="msg-meta"><strong>${esc(m.name)}</strong>${tag}<span class="msg-time">hoy</span></div>
      ${m.text ? `<div class="msg-text">${esc(m.text)}</div>` : ''}${embed}</div></div>`;
  }
  if (chat) {
    if (reduced) {
      chat.innerHTML = SCRIPT.map(msgHtml).join('');
      if (typing) typing.textContent = 'Mensaje en #general';
    } else {
      let i = 0;
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      (async function loop() {
        for (;;) {
          chat.innerHTML = '';
          for (const m of SCRIPT) {
            if (m.who !== 'bot' && typing) {
              const cmd = m.text.startsWith('/') ? m.text : 'Mensaje en #general';
              typing.textContent = '';
              for (const ch of cmd) { typing.textContent += ch; await sleep(55); }
              await sleep(320);
              typing.textContent = '';
            } else if (typing) {
              typing.textContent = 'MamamuBot está escribiendo…';
              await sleep(650);
              typing.textContent = '';
            }
            chat.insertAdjacentHTML('beforeend', msgHtml(m));
            await sleep(1150);
          }
          await sleep(4200);
          i++;
        }
      })();
    }
  }

  /* Datos públicos: proyectos + reseñas aprobadas */
  let allProjects = [];
  let activeFilter = 'all';
  const SERVICE_LABEL = { bot: 'Bot de Discord', web: 'Página web', ambos: 'Bot + web', otro: 'Otro servicio' };
  function renderProjects() {
    const grid = $('#projectsGrid');
    const empty = $('#projectsEmpty');
    if (!grid) return;
    const list = allProjects.filter((p) => activeFilter === 'all' || p.type === activeFilter);
    grid.innerHTML = list.map((p) => `
      <article class="project-card">
        <div class="project-media">${p.image_url
          ? `<img src="${esc(p.image_url)}" alt="Foto del proyecto ${esc(p.title)}" loading="lazy">`
          : (p.type === 'bot' ? '🤖' : p.type === 'livery' ? '🚗' : '🌐')}</div>
        <div class="project-body">
          <p class="project-type">${p.type === 'bot' ? '🤖 Bot de Discord' : p.type === 'livery' ? '🚗 Livery ERLC' : '🌐 Página web'}</p>
          <h3>${esc(p.title)}</h3>
          <p>${esc(p.description)}</p>
          ${p.tags ? `<ul class="tag-list">${p.tags.split(',').map((t) => t.trim()).filter(Boolean).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
          ${p.link_url ? `<p style="margin-top:1rem"><a href="${esc(p.link_url)}" ${p.link_url.startsWith('/') ? '' : 'target="_blank" rel="noopener noreferrer"'}>${p.type === 'livery' ? 'Ver en la tienda y comprar →' : 'Ver proyecto →'}</a></p>` : ''}
        </div>
      </article>`).join('');
    if (empty) empty.hidden = list.length > 0;
  }
  $$('.filter-btn[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('.filter-btn[data-filter]').forEach((b) => b.classList.toggle('is-active', b === btn));
      activeFilter = btn.dataset.filter;
      renderProjects();
    });
  });
  function starsHtml(rating) {
    return `<span class="stars-static" aria-label="${rating} de 5 estrellas">${'★'.repeat(rating)}${'☆'.repeat(5 - rating)}</span>`;
  }
  async function loadPublic() {
    try {
      const data = await api('/api/public/bootstrap');
      // Las liveries publicadas también aparecen en proyectos (filtro 🚗).
      const liveryProjects = (data.liveries || []).map((l) => ({
        id: `livery-${l.id}`, type: 'livery', title: l.name, description: l.description,
        image_url: l.preview_url, link_url: '/liveries',
        tags: [l.car_model,
          l.price_robux ? `${Number(l.price_robux).toLocaleString('es-ES')} Robux` : null,
          l.price_eur ? `${Number(l.price_eur).toLocaleString('es-ES', { minimumFractionDigits: 2 })} €` : null,
        ].filter(Boolean).join(', '),
      }));
      allProjects = [...liveryProjects, ...(data.projects || [])];
      renderProjects();
      const grid = $('#reviewsGrid');
      const reviews = data.reviews || [];
      if (grid) {
        grid.innerHTML = reviews.map((r) => `
          <article class="review-card">
            <div class="review-head">
              <div class="review-avatar" aria-hidden="true">${esc(r.name.charAt(0).toUpperCase())}</div>
              <div><strong>${esc(r.name)}</strong><br><span class="review-service">${esc(SERVICE_LABEL[r.service] || r.service)}</span></div>
              <span class="review-date">${fmtDate(r.created_at)}</span>
            </div>
            ${starsHtml(r.rating)}
            <p style="margin-top:.6rem">${esc(r.text)}</p>
          </article>`).join('');
      }
      const empty = $('#reviewsEmpty');
      if (empty) empty.hidden = reviews.length > 0;
      const stats = data.reviewStats || {};
      if (stats.total > 0 && stats.average) {
        const summary = $('#reviewsSummary');
        if (summary) summary.textContent = `Valoración media de ${stats.average.toLocaleString('es-ES')} sobre 5 en ${stats.total} ${stats.total === 1 ? 'opinión verificada' : 'opiniones verificadas'}.`;
        const hero = $('#heroRating');
        if (hero) {
          hero.hidden = false;
          hero.innerHTML = `${starsHtml(Math.round(stats.average))} ${stats.average.toLocaleString('es-ES')}/5 · ${stats.total} ${stats.total === 1 ? 'opinión' : 'opiniones'} de clientes`;
        }
      }
    } catch (e) {
      renderProjects();
      const empty = $('#reviewsEmpty');
      if (empty) empty.hidden = false;
    }
  }
  loadPublic();

  /* Demo interactiva del bot */
  const demoLog = $('#demoLog');
  const DEMO = {
    '/bienvenida': { text: '¡Bienvenido/a al servidor! 🎉', embed: '<strong>🎉 ¡Nuevo miembro!</strong><br>Lee las normas, elige tus roles y preséntate en #general.' },
    '/nivel': { text: '', embed: '<strong>⭐ Tu nivel</strong><br>Nivel 12 · 3.450 XP<br>▰▰▰▰▰▰▰▰▱▱ 80% para el nivel 13<br>🏆 Puesto #4 del servidor' },
    '/ticket': { text: 'Ticket creado 🎟️', embed: '<strong>🎟️ ticket-0042</strong><br>Canal privado creado. El equipo te responderá aquí mismo.' },
    '/sorteo': { text: '', embed: '<strong>🎁 ¡Sorteo activo!</strong><br>Premio: rol VIP durante 1 mes<br>Reacciona con 🎉 para participar · Termina en 23 h' },
    '/ayuda': { text: 'Estos son algunos comandos que puedo tener en tu servidor:', embed: '<strong>🤖 Comandos</strong><br>/bienvenida · /nivel · /ticket · /sorteo · /moderación · /música<br>Y los que inventemos para tu comunidad.' },
  };
  function demoPush(html) {
    if (!demoLog) return;
    demoLog.insertAdjacentHTML('beforeend', html);
    demoLog.scrollTop = demoLog.scrollHeight;
  }
  function runDemo(raw) {
    const cmd = String(raw || '').trim().toLowerCase().split(/\s+/)[0];
    if (!cmd) return;
    demoPush(msgHtml({ who: 'user', name: 'Tú', text: cmd }));
    const reply = DEMO[cmd] || {
      text: `Ese comando no está en la demo, pero en tu servidor puedo crear el que quieras. Prueba /ayuda 😉`,
    };
    setTimeout(() => demoPush(msgHtml({ who: 'bot', name: 'MamamuBot', ...reply })), reduced ? 0 : 420);
  }
  $$('.cmd-btn').forEach((btn) => btn.addEventListener('click', () => runDemo(btn.dataset.cmd)));
  const demoForm = $('#demoForm');
  if (demoForm) {
    demoForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('#demoInput');
      runDemo(input.value);
      input.value = '';
    });
    demoPush(msgHtml({ who: 'bot', name: 'MamamuBot', text: '¡Hola! Soy la demo de Mamamu987. Pulsa un comando o escribe /ayuda 👇' }));
  }

  /* Configurador de proyecto */
  const FEATURES = {
    bot: ['Bienvenidas con imagen', 'Moderación automática', 'Tickets de soporte', 'Niveles y rangos', 'Economía y tienda', 'Sorteos', 'Música', 'Roles automáticos', 'Avisos de directos', 'Logs y seguridad'],
    web: ['Diseño a medida', 'Animaciones avanzadas', 'Modo claro/oscuro', 'Formulario de contacto', 'Reservas o pedidos', 'Tienda online', 'Blog o noticias', 'Panel privado', 'SEO básico', 'Multidioma'],
  };
  let configKind = 'bot';
  const selected = { bot: new Set(), web: new Set() };
  function configText() {
    const kindLabel = configKind === 'bot' ? 'un bot de Discord' : 'una página web';
    const feats = [...selected[configKind]];
    const idea = ($('#configIdea')?.value || '').trim();
    const lines = [
      `¡Hola Mamamu987! Quiero ${kindLabel} a medida.`,
      feats.length ? `Funciones que me interesan: ${feats.join(', ')}.` : 'Aún no sé qué funciones necesito, ¿me asesoras?',
    ];
    if (idea) lines.push(`Mi idea: ${idea}`);
    lines.push('¿Me pasas presupuesto y plazos? ¡Gracias!');
    return lines.join('\n');
  }
  function renderConfig() {
    const grid = $('#chipGrid');
    if (!grid) return;
    grid.innerHTML = FEATURES[configKind].map((f) =>
      `<button type="button" class="chip${selected[configKind].has(f) ? ' is-on' : ''}" data-feature="${esc(f)}" aria-pressed="${selected[configKind].has(f)}">${esc(f)}</button>`,
    ).join('');
    $$('.chip', grid).forEach((chip) => chip.addEventListener('click', () => {
      const f = chip.dataset.feature;
      if (selected[configKind].has(f)) selected[configKind].delete(f); else selected[configKind].add(f);
      renderConfig();
    }));
    const n = selected[configKind].size;
    const meter = $('#configMeter');
    if (meter) meter.style.width = `${Math.min(100, n * 12)}%`;
    const level = $('#configLevel');
    if (level) {
      level.textContent = n === 0 ? 'Elige funciones para ver el alcance'
        : n <= 3 ? 'Alcance esencial 🌱'
        : n <= 6 ? 'Alcance profesional 🚀'
        : 'Proyecto completo a medida 👑';
    }
    const msg = $('#configMessage');
    if (msg) msg.textContent = configText();
  }
  $$('.config-tab').forEach((tab) => tab.addEventListener('click', () => {
    $$('.config-tab').forEach((t) => {
      t.classList.toggle('is-active', t === tab);
      t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
    });
    configKind = tab.dataset.kind;
    renderConfig();
  }));
  const ideaInput = $('#configIdea');
  if (ideaInput) ideaInput.addEventListener('input', renderConfig);
  renderConfig();

  async function copyText(text, noteEl, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      setNote(noteEl, okMsg, true);
    } catch (e) {
      setNote(noteEl, 'No se pudo copiar automáticamente; selecciona el texto y cópialo a mano.', false);
    }
  }
  const copyConfigBtn = $('#copyConfigBtn');
  if (copyConfigBtn) copyConfigBtn.addEventListener('click', () =>
    copyText(configText(), $('#configNote'), '✅ Mensaje copiado. Pégamelo en Discord (Mamamu987).'));
  const copyUserBtn = $('#copyUserBtn');
  if (copyUserBtn) copyUserBtn.addEventListener('click', () =>
    copyText('Mamamu987', $('#copyUserNote'), '✅ Usuario copiado: Mamamu987'));
  const ticketFromConfigBtn = $('#ticketFromConfigBtn');
  if (ticketFromConfigBtn) ticketFromConfigBtn.addEventListener('click', () => {
    const msg = $('#ticketMessage');
    const subject = document.querySelector('#ticketForm [name="subject"]');
    const category = document.querySelector('#ticketForm [name="category"]');
    if (msg) msg.value = configText();
    if (subject && !subject.value) subject.value = configKind === 'bot' ? 'Quiero un bot de Discord a medida' : 'Quiero una página web a medida';
    if (category) category.value = configKind;
    document.getElementById('contacto')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    setNote($('#ticketNote'), 'He rellenado tu idea en el ticket. Completa tu nombre y correo y envíalo 👇', true);
  });

  /* Reseñas: estrellas + envío */
  let rating = 0;
  const starBtns = $$('#starsInput button');
  function paintStars() {
    starBtns.forEach((b) => b.classList.toggle('is-on', Number(b.dataset.star) <= rating));
  }
  starBtns.forEach((b) => {
    b.addEventListener('click', () => { rating = Number(b.dataset.star); paintStars(); });
    b.addEventListener('mouseenter', () => {
      starBtns.forEach((x) => x.classList.toggle('is-on', Number(x.dataset.star) <= Number(b.dataset.star)));
    });
    b.addEventListener('mouseleave', paintStars);
  });
  const reviewForm = $('#reviewForm');
  if (reviewForm) {
    reviewForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const note = $('#reviewNote');
      const fd = new FormData(reviewForm);
      if (!rating) { setNote(note, 'Elige una valoración de 1 a 5 estrellas ⭐', false); return; }
      const btn = reviewForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const data = await api('/api/reviews', {
          method: 'POST',
          body: JSON.stringify({
            name: fd.get('name'), service: fd.get('service'), text: fd.get('text'),
            rating, website: fd.get('website') || '',
          }),
        });
        setNote(note, `✅ ${data.message}`, true);
        reviewForm.reset(); rating = 0; paintStars();
      } catch (err) {
        setNote(note, err.message, false);
      } finally { btn.disabled = false; }
    });
  }

  /* Tickets */
  let ticketSession = null; // { id, token }
  try {
    const saved = sessionStorage.getItem('mamamu-ticket');
    if (saved) ticketSession = JSON.parse(saved);
  } catch (e) { /* sin almacenamiento */ }
  const STATUS_LABEL = { open: 'Abierto', pending: 'En espera', closed: 'Cerrado' };
  function renderThread(ticket) {
    const box = $('#ticketThread');
    if (!box) return;
    box.hidden = false;
    $('#threadSubject').textContent = `🎟️ ${ticket.subject}`;
    $('#threadMeta').textContent = `${ticket.name} · ${ticket.email} · creado el ${fmtDate(ticket.created_at)}`;
    const pill = $('#threadStatus');
    pill.textContent = STATUS_LABEL[ticket.status] || ticket.status;
    pill.className = `status-pill status-${ticket.status}`;
    $('#threadMessages').innerHTML = (ticket.messages || []).map((m) => `
      <div class="bubble ${m.sender === 'admin' ? 'bubble-admin' : 'bubble-customer'}">
        <div class="bubble-meta">${m.sender === 'admin' ? 'Mamamu987' : 'Tú'} · ${fmtDateTime(m.created_at)}</div>
        <p>${esc(m.body)}</p>
      </div>`).join('');
    const log = $('#threadMessages');
    log.scrollTop = log.scrollHeight;
    const replyForm = $('#ticketReplyForm');
    if (replyForm) replyForm.style.display = ticket.status === 'closed' ? 'none' : '';
  }
  async function refreshThread() {
    if (!ticketSession) return;
    const data = await api(`/api/tickets/${ticketSession.id}`, {
      headers: { authorization: `Bearer ${ticketSession.token}` },
    });
    renderThread(data.ticket);
  }
  const ticketForm = $('#ticketForm');
  if (ticketForm) {
    ticketForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const note = $('#ticketNote');
      const fd = new FormData(ticketForm);
      const btn = ticketForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const data = await api('/api/tickets', {
          method: 'POST',
          body: JSON.stringify({
            name: fd.get('name'), email: fd.get('email'), subject: fd.get('subject'),
            category: fd.get('category'), message: fd.get('message'), website: fd.get('website') || '',
          }),
        });
        setNote(note, `✅ ${data.message}`, true);
        const box = $('#accessCodeBox');
        if (box) {
          box.hidden = false;
          $('#accessCodeValue').textContent = data.accessCode;
          box.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
        }
        ticketSession = { id: data.ticketId, token: data.token };
        try { sessionStorage.setItem('mamamu-ticket', JSON.stringify(ticketSession)); } catch (err) { /* ok */ }
        ticketForm.reset();
        await refreshThread().catch(() => {});
      } catch (err) {
        setNote(note, err.message, false);
      } finally { btn.disabled = false; }
    });
  }
  const copyCodeBtn = $('#copyCodeBtn');
  if (copyCodeBtn) copyCodeBtn.addEventListener('click', () =>
    copyText($('#accessCodeValue')?.textContent || '', $('#ticketNote'), '✅ Código copiado. Guárdalo en un sitio seguro.'));
  const accessForm = $('#ticketAccessForm');
  if (accessForm) {
    accessForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const note = $('#ticketAccessNote');
      const fd = new FormData(accessForm);
      const btn = accessForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const data = await api('/api/tickets/access', {
          method: 'POST',
          body: JSON.stringify({ email: fd.get('email'), code: fd.get('code') }),
        });
        ticketSession = { id: data.ticket.id, token: data.token };
        try { sessionStorage.setItem('mamamu-ticket', JSON.stringify(ticketSession)); } catch (err) { /* ok */ }
        setNote(note, '✅ Ticket encontrado. Aquí tienes tu conversación 👇', true);
        renderThread(data.ticket);
        $('#ticketThread')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
      } catch (err) {
        setNote(note, err.message, false);
      } finally { btn.disabled = false; }
    });
  }
  const replyForm = $('#ticketReplyForm');
  if (replyForm) {
    replyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const note = $('#threadNote');
      if (!ticketSession) { setNote(note, 'Accede primero con tu correo y código.', false); return; }
      const fd = new FormData(replyForm);
      const btn = replyForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await api(`/api/tickets/${ticketSession.id}/messages`, {
          method: 'POST',
          headers: { authorization: `Bearer ${ticketSession.token}` },
          body: JSON.stringify({ message: fd.get('message') }),
        });
        replyForm.reset();
        setNote(note, '✅ Mensaje enviado. Mamamu987 recibirá una notificación.', true);
        await refreshThread();
      } catch (err) {
        setNote(note, err.message, false);
      } finally { btn.disabled = false; }
    });
  }
  const refreshBtn = $('#threadRefreshBtn');
  if (refreshBtn) refreshBtn.addEventListener('click', () =>
    refreshThread().then(() => setNote($('#threadNote'), 'Actualizado.', true))
      .catch((err) => setNote($('#threadNote'), err.message, false)));
  const closeBtn = $('#threadCloseBtn');
  if (closeBtn) closeBtn.addEventListener('click', () => { $('#ticketThread').hidden = true; });
})();
