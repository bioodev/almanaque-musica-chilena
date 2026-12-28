/* Almanaque — Música chilena 2026 · app vanilla, cero dependencias
 * Seguridad: todo texto dinámico pasa por esc() antes de entrar a innerHTML
 * (los datos vienen de Instagram/OCR/Deezer/YouTube y se tratan como no confiables).
 * Interacción: enlaces de sección con hash (#discos, #artistas…), fichas con <details>,
 * filtros con aria-pressed, wizard con radios/checkboxes nativos, render por tramos.
 */
(function () {
  'use strict';
  const D = window.ALMANAQUE;
  if (!D) { document.getElementById('lede').textContent = 'No se encontró data.js'; return; }

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => (s || '').toString().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const nf = new Intl.NumberFormat('es-CL');
  const ART = new Map(D.artistas.map((a) => [a.id, a]));
  const baseUrl = () => location.href.split('#')[0];
  const workUrl = (id) => baseUrl() + '#discos?obra=' + encodeURIComponent(id);
  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 1900);
  }
  async function shareLink(url, title) {
    if (navigator.share) {
      try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); toast('Enlace copiado'); }
    catch (e) { window.prompt('Copiá el enlace', url); }
  }
  function showQr(url, title) {
    const dlg = $('#qr-dialog');
    const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
    $('#qr-box').innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true, alt: 'QR: ' + title });
    $('#qr-url').textContent = url;
    $('#qr-title').textContent = title;
    if (!dlg.open) dlg.showModal();
  }

  function showBc(o) {
    const dlg = $('#bc-dialog');
    const kind = o.bc.tipo === 'track' ? 'track' : 'album';
    const id = encodeURIComponent(String(o.bc.id));
    $('#bc-title').textContent = `${o.artista} — ${o.obra}`;
    $('#bc-box').innerHTML = `<iframe title="Bandcamp: ${esc(o.obra)} de ${esc(o.artista)}" src="https://bandcamp.com/EmbeddedPlayer/v=2/${kind}=${id}/size=large/tracklist=false/artwork=small/transparent=true/" seamless="true" loading="lazy" width="100%" height="340"></iframe>`;
    const a = $('#bc-open'); if (a) a.href = o.bc.url;
    if (!dlg.open) dlg.showModal();
  }

  const VIEWS = ['discos', 'artistas', 'listas', 'recomendador', 'acerca'];
  const PAGE = 80;
  const state = {
    tab: 'discos', q: '', formato: '', anio: '2026', orden: 'ponderado', tags: new Set(), solo2026: true,
    limit: PAGE, qa: '', ql: '',
  };

  // ---------- cabecera ----------
  $('#lede').textContent = `${D.meta.cuentas} cuentas de Instagram y ${D.meta.prensa} listas de prensa armaron el mapa del año: ${D.meta.posts} posts, ${nf.format(D.meta.menciones)} menciones y ${D.meta.obras} discos, EP y canciones. Busca, filtra o deja que el recomendador te arme una lista según tus gustos.`;
  $('#dateline').innerHTML = [
    `<span><b>${D.meta.posts}</b> posts</span>`,
    `<span><b>${D.meta.prensa}</b> listas de prensa</span>`,
    `<span><b>${D.meta.cuentas}</b> cuentas</span>`,
    `<span><b>${nf.format(D.meta.menciones)}</b> menciones</span>`,
    `<span><b>${D.meta.obras}</b> obras</span>`,
    `<span><b>${D.meta.artistas}</b> artistas</span>`,
  ].join('');

  // ---------- enrutado por hash ----------
  function setView(hashName) {
    const [raw, qs] = (hashName || 'discos').split('?');
    const v = VIEWS.includes(raw) ? raw : 'discos';
    state.tab = v;
    $$('.view').forEach((s) => { s.hidden = s.id !== 'view-' + v; });
    $$('#tabs a').forEach((a) => {
      if (a.dataset.view === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (v === 'artistas' && !state.builtArt) { renderArtistas(); state.builtArt = true; }
    if (v === 'listas' && !state.builtList) { renderListas(); state.builtList = true; }
    if (v === 'acerca' && !state.builtAcerca) { renderAcerca(); state.builtAcerca = true; }
    if (v === 'recomendador') { /* form ya armado */ }
    if (qs) { const obraId = new URLSearchParams(qs).get('obra'); if (obraId) openWork(obraId); }
  }

  function openWork(id) {
    const o = D.obras.find((x) => x.id === id); if (!o) return;
    state.q = ''; state.formato = ''; state.tags.clear(); state.limit = PAGE;
    state.solo2026 = false; state.orden = 'ponderado';
    state.anio = '2026';
    const qi = $('#q'); if (qi) qi.value = '';
    const fi = $('#formato'); if (fi) fi.value = '';
    const ai = $('#anio'); if (ai) ai.value = '2026';
    const ck = $('#solo2026'); if (ck) ck.checked = false;
    $$('#tagbar .tagbtn').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    const rows = filteredObras();
    const idx = rows.findIndex((x) => x.id === id); if (idx < 0) return;
    state.limit = Math.max(state.limit, Math.ceil((idx + 1) / PAGE) * PAGE);
    renderDiscos();
    const det = document.querySelector('details.item[data-id="' + CSS.escape(id) + '"]');
    if (det) { det.open = true; det.scrollIntoView({ block: 'start' }); }
  }
  window.addEventListener('hashchange', () => setView(location.hash.slice(1)));

  // ---------- filtros de género (aria-pressed) ----------
  function buildTagbar() {
    $('#tagbar').innerHTML = D.vocab.map((t) => `<button type="button" class="tagbtn" aria-pressed="false" data-tag="${esc(t.tag)}">${esc(t.label)}</button>`).join('');
    $('#tagbar').addEventListener('click', (e) => {
      const b = e.target.closest('.tagbtn'); if (!b) return;
      const t = b.dataset.tag;
      if (state.tags.has(t)) state.tags.delete(t); else state.tags.add(t);
      b.setAttribute('aria-pressed', state.tags.has(t) ? 'true' : 'false');
      renderDiscos();
    });
  }

  // ---------- discos ----------
  const maxP = Math.max(0.01, ...D.obras.map((o) => o.p2026 || 0));

  function anioGrupo(o) {
    if (!o.anio) return 'sin';
    return o.anio >= 2025 ? String(o.anio) : 'historicos';
  }

  function buildAnioFilter() {
    const cnt = {};
    for (const o of D.obras) { const g = anioGrupo(o); cnt[g] = (cnt[g] || 0) + 1; }
    const years = Object.keys(cnt).filter((k) => /^\d+$/.test(k)).sort((a, b) => b - a);
    const sel = $('#anio');
    const opts = [['', `Todos (${D.obras.length})`]]
      .concat(years.map((y) => [y, `${y} (${cnt[y]})`]))
      .concat([['historicos', `Históricos · 2024 o antes (${cnt.historicos || 0})`],
               ['sin', `Sin año (${cnt.sin || 0})`]]);
    sel.innerHTML = opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
    sel.value = state.anio || '';
  }

  function filteredObras() {
    const q = norm(state.q);
    let rows = D.obras.filter((o) => {
      if (state.formato && o.formato !== state.formato) return false;
      if (state.anio && anioGrupo(o) !== state.anio) return false;
      if (state.solo2026 && !(o.p2026 > 0)) return false;
      if (state.tags.size) { for (const t of state.tags) if (!(o.tags || []).includes(t)) return false; }
      if (q) {
        const hay = norm(o.obra + ' ' + o.artista + ' ' + (o.fuentes || []).map((f) => f.a).join(' '));
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const s = state.orden;
    if (s === 'ponderado') rows.sort((a, b) => (b.p2026 - a.p2026) || (b.n - a.n));
    else if (s === 'listas') rows.sort((a, b) => (b.n - a.n) || (b.p2026 - a.p2026));
    else if (s === 'az') rows.sort((a, b) => a.obra.localeCompare(b.obra, 'es'));
    else if (s === 'anio') rows.sort((a, b) => (b.anio || 0) - (a.anio || 0));
    return rows;
  }

  function fmtLabel(f) {
    return ({ album: 'álbum', ep: 'EP', single: 'single', cancion: 'canción' })[f] || f || '';
  }

  function fmtViews(n) {
    if (!n) return '';
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + ' M';
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace('.', ',') + ' mil';
    return String(n);
  }

  function thumb(url) {
    // portada chica para la fila (Deezer guarda 500x500; pedimos 250)
    return (url || '').replace('/500x500-', '/250x250-');
  }

  function bestSource(o) {
    let best = null;
    for (const f of (o.fuentes || [])) {
      if (f.p == null) continue;
      if (!best || f.p < best.p) best = f;
    }
    return best;
  }

  function listSize(sc) {
    const f = D.fuentes.find((x) => x.sc === sc);
    if (!f) return null;
    const ps = f.items.map((i) => i.p).filter((x) => x != null);
    return ps.length ? Math.max(...ps) : null;
  }

  function itemBody(o) {
    const art = ART.get(o.artista_id) || {};
    const fuentes = (o.fuentes || []).map((f) =>
      `<li><a class="who" href="${esc(f.u || '#')}" target="_blank" rel="noopener">${f.k === 'prensa' ? esc(f.a) : '@' + esc(f.a)}</a> <span class="p">${f.f ? esc(f.f) : ''}${f.p ? ' · #' + f.p : ''}</span></li>`).join('');
    const bs = bestSource(o);
    const bsN = bs ? listSize(bs.sc) : null;
    const bestLine = bs
      ? `<p class="d-best">Mejor puesto: <b>#${bs.p}</b> en <a href="${esc(bs.u)}" target="_blank" rel="noopener">@${esc(bs.a)}</a>${bsN ? ` (lista de ${bsN})` : ''}</p>`
      : '';
    const listen = [];
    if (o.dz && o.dz.url) listen.push(`<a class="primary" href="${esc(o.dz.url)}" target="_blank" rel="noopener">Deezer</a>`);
    if (o.am && o.am.url) listen.push(`<a class="primary" href="${esc(o.am.url)}" target="_blank" rel="noopener">Apple Music</a>`);
    const yts = (o.yts && o.yts.length) ? o.yts : (o.yt && o.yt.url ? [{ url: o.yt.url, views: o.yt.views, channel: '' }] : []);
    yts.slice(0, 3).forEach((v, i) => {
      listen.push(`<a class="primary" href="${esc(v.url)}" target="_blank" rel="noopener">YouTube${i ? ' ' + (i + 1) : ''}${v.views ? ' · ' + fmtViews(v.views) : ''}${v.channel ? ' · ' + esc(v.channel) : ''}</a>`);
    });
    if (!yts.length) listen.push(`<a href="${esc(o.search.youtube)}" target="_blank" rel="noopener">Buscar en YouTube</a>`);
    listen.push(`<a href="${esc(o.search.spotify)}" target="_blank" rel="noopener">Buscar en Spotify</a>`);
    if (o.bc && o.bc.url) listen.push(`<a class="primary" href="${esc(o.bc.url)}" target="_blank" rel="noopener">Bandcamp</a>`);
    else listen.push(`<a href="${esc(o.search.bandcamp)}" target="_blank" rel="noopener">Bandcamp</a>`);
    listen.push(`<a href="${esc(o.search.rym)}" target="_blank" rel="noopener">Rate Your Music</a>`);
    if (!(o.dz && o.dz.url)) listen.push(`<a href="${esc(o.search.deezer)}" target="_blank" rel="noopener">Buscar en Deezer</a>`);
    const more = [];
    if (art.wiki && art.wiki.url) more.push(`<a href="${esc(art.wiki.url)}" target="_blank" rel="noopener">Wikipedia</a>`);
    if (art.mp && art.mp.url) more.push(`<a href="${esc(art.mp.url)}" target="_blank" rel="noopener">MúsicaPopular.cl</a>`);
    more.push(`<a href="${esc(o.search.instagram)}" target="_blank" rel="noopener">Instagram${art.handle ? ' · @' + esc(art.handle) : ''}</a>`);
    more.push(`<a href="${esc(o.search.songkick)}" target="_blank" rel="noopener">En vivo (Songkick)</a>`);
    more.push(`<a href="${esc(o.search.setlist)}" target="_blank" rel="noopener">Setlist.fm</a>`);
    more.push(`<a href="${esc(o.search.concertarchives)}" target="_blank" rel="noopener">Concert Archives</a>`);
    more.push(`<a href="${esc(o.search.web)}" target="_blank" rel="noopener">Sitio web / Linktree</a>`);
    const actions = [
      o.bc && o.bc.id ? `<button type="button" class="linkbtn" data-bc="${esc(o.id)}">Reproducir en Bandcamp</button>` : '',
      `<button type="button" class="linkbtn" data-share="${esc(o.id)}">Compartir</button>`,
      `<button type="button" class="linkbtn" data-qr="${esc(o.id)}">QR</button>`,
    ].filter(Boolean);
    const stats = [];
    if (o.dz && o.dz.fecha) stats.push('Lanzamiento: ' + esc(o.dz.fecha));
    if (o.dz && o.dz.tracks) stats.push(o.dz.tracks + ' pistas');
    if (o.dz && o.dz.label) stats.push('Sello: ' + esc(o.dz.label));
    if (o.dz && o.dz.fans) stats.push(nf.format(o.dz.fans) + ' fans en Deezer');
    if (o.yt && o.yt.views) stats.push(fmtViews(o.yt.views) + ' vistas en el video top');
    if (o.dz && o.dz.genres && o.dz.genres.length) stats.push('Deezer: ' + o.dz.genres.map(esc).join(', '));
    const cover = o.dz && o.dz.cover
      ? `<img class="cover" src="${esc(o.dz.cover)}" alt="Portada de ${esc(o.obra)}" width="220" height="220" referrerpolicy="no-referrer">`
      : '<div class="cover placeholder">sin portada</div>';
    const tags = ['<span class="pill acc">' + esc(fmtLabel(o.formato)) + '</span>']
      .concat((o.tags || []).map((t) => `<span class="pill">${esc(t)}</span>`))
      .concat(o.anio ? [`<span class="pill num">${o.anio}</span>`] : []).join('');
    return `
      <div class="detail">
        <h3 class="d-title">${esc(o.obra)}</h3>
        <div class="d-cover">${cover}</div>
        <p class="d-artist">${esc(o.artista)}</p>
        <div class="d-tags">${tags}</div>
        <div class="d-links">
          <h4>Escuchar</h4>
          <div class="links">${listen.join('')}</div>
          <h4>Más del artista</h4>
          <div class="links">${more.join('')}</div>
          <div class="links">${actions.join('')}</div>
        </div>
        <div class="d-who">
          <h4>Quién lo recomendó</h4>
          <ul class="srclist">${fuentes || '<li class="who">—</li>'}</ul>
          ${bestLine}
          ${(o.refs && o.refs.length) ? `<h4>Referencia</h4><div class="links">${o.refs.map((r) => `<a href="${esc(r.u)}" target="_blank" rel="noopener">${esc(r.t)}</a>`).join('')}</div>` : ''}
        </div>
        ${stats.length ? `<p class="d-stats">${stats.join(' · ')}</p>` : ''}
      </div>`;
  }

  function itemHtml(o, i) {
    const pos = String(i + 1).padStart(2, '0');
    const tags = (o.tags || []).slice(0, 2).map((t) => `<span class="pill">${esc(t)}</span>`).join('');
    const cover = o.dz && o.dz.cover
      ? `<img class="thumb" src="${esc(thumb(o.dz.cover))}" alt="" width="56" height="56" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
      : '<span class="thumb ph" aria-hidden="true"></span>';
    return `<details class="item" data-id="${esc(o.id)}">
      <summary>
        <span class="pos">${pos}</span>
        ${cover}
        <span class="main">
          <span class="it-title">${esc(o.obra)}</span>
          <span class="it-artist">${esc(o.artista)}</span>
          <span class="it-meta">${o.formato && o.formato !== 'album' ? `<span class="pill acc">${esc(o.formato)}</span>` : ''}${tags}${o.anio ? `<span class="pill num">${o.anio}</span>` : ''}<span class="pill nlistas">${o.n} lista${o.n === 1 ? '' : 's'}</span></span>
        </span>
      </summary>
      <div class="item-body"></div>
    </details>`;
  }

  function renderDiscos() {
    const rows = filteredObras();
    const slice = rows.slice(0, state.limit);
    $('#ranking').innerHTML = slice.map(itemHtml).join('') || '<p class="empty">Sin resultados. Prueba con otra búsqueda o quitá filtros.</p>';
    $('#count').textContent = `${nf.format(rows.length)} de ${D.obras.length} obras` +
      (state.tags.size ? ` · ${[...state.tags].join(', ')}` : '') + ` · orden: ${state.orden}`;
    const more = $('#more');
    const rest = rows.length - slice.length;
    more.hidden = rest <= 0;
    more.textContent = `Mostrar ${Math.min(PAGE, rest)} más de ${nf.format(rest)}`;
  }

  // los <details> construyen su cuerpo la primera vez que se abren (render diferido)
  const rankingEl = $('#ranking');
  rankingEl.addEventListener('toggle', (e) => {
    const d = e.target;
    if (!d || !d.matches || !d.matches('details.item') || !d.open) return;
    const body = d.querySelector('.item-body');
    if (!body || body.dataset.built) return;
    const o = D.obras.find((x) => x.id === d.dataset.id);
    body.innerHTML = itemBody(o);
    body.dataset.built = '1';
  }, true);

  $('#more').addEventListener('click', () => { state.limit += PAGE; renderDiscos(); });

  // ---------- artistas ----------
  function renderArtistas() {
    const q = norm(state.qa);
    const rows = D.artistas.filter((a) => !q || norm(a.artista + ' ' + (a.tags || []).join(' ')).includes(q))
      .sort((a, b) => (b.p2026 - a.p2026) || (b.n - a.n));
    $('#countA').textContent = `${nf.format(rows.length)} artistas`;
    $('#gridA').innerHTML = rows.map((a) => {
      const dz = a.dz && a.dz.url ? `<a class="primary" href="${esc(a.dz.url)}" target="_blank" rel="noopener">Deezer${a.dz.fans ? ' · ' + nf.format(a.dz.fans) + ' fans' : ''}</a>` : '';
      return `<article class="acard">
        <h3>${esc(a.artista)}</h3>
        <p class="am">${a.n} lista${a.n === 1 ? '' : 's'} · ${a.obras} obra${a.obras === 1 ? '' : 's'}${a.p2026 ? ' · ponderado ' + a.p2026.toFixed(1) : ''}</p>
        <div class="tags">${(a.tags || []).map((t) => `<span class="pill">${esc(t)}</span>`).join('')}</div>
        <div class="links">${dz}
          <a href="${esc(a.search.spotify)}" target="_blank" rel="noopener">Spotify</a>
          <a href="${esc(a.search.youtube)}" target="_blank" rel="noopener">YouTube</a>
          <a href="${esc(a.search.bandcamp)}" target="_blank" rel="noopener">Bandcamp</a>
          <a href="${esc(a.search.rym)}" target="_blank" rel="noopener">RYM</a>
          <a href="${esc(a.search.setlist)}" target="_blank" rel="noopener">Setlist.fm</a>
          <a href="${esc(a.search.concertarchives)}" target="_blank" rel="noopener">Concert Archives</a>
          ${a.wiki && a.wiki.url ? `<a href="${esc(a.wiki.url)}" target="_blank" rel="noopener">Wikipedia</a>` : ''}
          ${a.mp && a.mp.url ? `<a href="${esc(a.mp.url)}" target="_blank" rel="noopener">MúsicaPopular.cl</a>` : ''}
        </div>
      </article>`;
    }).join('') || '<p class="empty">Sin resultados.</p>';
  }

  // ---------- listas ----------
  function renderListas() {
    const q = norm(state.ql);
    const rows = D.fuentes.filter((f) => {
      if (!q) return true;
      if (norm(f.autor + ' ' + f.tipo + ' ' + f.fecha).includes(q)) return true;
      return f.items.some((it) => norm((it.o || '') + ' ' + it.a).includes(q));
    });
    $('#countL').textContent = `${rows.length} listas`;
    $('#listas').innerHTML = rows.map((f) => {
      const items = f.items.map((it) => `<li>${it.p ? `<span class="pn">${it.p}</span>` : ''}${it.o ? `<span class="o">${esc(it.o)}</span> — ` : ''}<span class="a">${esc(it.a)}</span></li>`).join('');
      return `<article class="lcard">
        <div class="lhead">
          <span class="lfecha">${esc(f.fecha)}</span>
          <h3 class="lautor">${f.k === 'prensa' ? esc(f.autor) : '@' + esc(f.autor)}</h3>
          <span class="ltipo">${esc(f.tipo)} · ${f.n} ítems · <a href="${esc(f.url)}" target="_blank" rel="noopener">${f.k === 'prensa' ? 'ver nota' : 'ver post'}</a></span>
        </div>
        ${items ? `<ul class="litems">${items}</ul>` : '<p class="hint">Sin recomendaciones (portada/teaser).</p>'}
      </article>`;
    }).join('') || '<p class="empty">Sin resultados.</p>';
  }

  // ---------- acerca ----------
  function renderAcerca() {
    $('#acerca').innerHTML = `
      <h2>Cómo está armado esto</h2>
      <p>Hecho por <a href="https://github.com/bioodev" target="_blank" rel="noopener">Enrique Fernández Mora (@bioodev)</a> con agentes de IA, bajo su dirección. <a href="https://github.com/bioodev/almanaque-musica-chilena" target="_blank" rel="noopener">Código en GitHub</a>.</p>
      <p>El almanaque junta <b>${D.meta.posts} posts públicos de Instagram</b> de <b>${D.meta.cuentas} cuentas</b> que recomiendan música chilena (listas de fin de año, tops, recaps mensuales y descubrimientos) y <b>${D.meta.prensa} ranking de prensa</b>: Citylab (Esenciales), La Tercera (Culto), La Máquina Medio y Rolling Stone Latino.</p>
      <h3>De dónde salen los datos</h3>
      <ul>
        <li>Caption y autor: endpoint público <code>oEmbed</code> de Instagram.</li>
        <li>Fecha: derivada del ID del post (shortcode), en hora de Santiago.</li>
        <li>Contenido: las slides de cada carrusel se descargaron del <code>embed</code> y se les hizo OCR; donde el OCR no alcanzaba se leyó la imagen.</li>
        <li>Enlaces y estadísticas: <b>API pública de Deezer</b> (fans, pistas, sello, fecha, portada) y <b>búsqueda de YouTube</b> (vistas del video más probable). Spotify y Bandcamp son enlaces de búsqueda por ahora.</li>
      </ul>
      <h3>Cómo se cuenta</h3>
      <p>Una <b>mención</b> es una fuente distinta (una cuenta) que recomienda la obra. Si la misma cuenta la repite, cuenta una vez. El <b>ranking ponderado</b> usa Borda normalizado: una lista rankeada aporta <code>(N − posición + 1) / N</code> (el 1º vale 1,0); una lista sin orden aporta 0,5. Así un puesto 3 en un top 10 pesa más que un puesto 3 en un top 50. La columna «ponderado 2026» usa solo listas publicadas en 2026.</p>
      <h3>Límites</h3>
      <ul>
        <li>${nf.format(D.obras.length)} obras y ${D.artistas.length} artistas incluyen listas de 2022/2025; el interruptor «Solo listas 2026» los deja fuera.</li>
        <li>Algunos nombres vienen de OCR y pueden tener erratas menores.</li>
        <li>Las estadísticas de Deezer y YouTube son una foto del ${esc(D.meta.corte)} y pueden no coincidir con el artista exacto cuando el buscador no lo encuentra (en ese caso hay link de búsqueda).</li>
        <li>No se descargaron videos de Instagram: solo portadas y texto.</li>
      </ul>
      <h3>Archivos</h3>
      <p>En el repositorio están las menciones (<code>data/recomendaciones.json</code>), las fuentes y el ranking (<code>data/ponderado.json</code>), sin los textos de las publicaciones.</p>`;
  }

  // ---------- wizard ----------
  function buildWizard() {
    const counts = {};
    D.obras.forEach((o) => (o.tags || []).forEach((t) => { counts[t] = (counts[t] || 0) + 1; }));
    const vocab = D.vocab.slice().sort((a, b) => (counts[b.tag] || 0) - (counts[a.tag] || 0));
    $('#wiz-tags').innerHTML = vocab.map((t) =>
      `<label class="chip"><input type="checkbox" name="wtag" value="${esc(t.tag)}"><span>${esc(t.label)}</span></label>`).join('');
    $('#artistas-list').innerHTML = D.artistas.map((a) => `<option value="${esc(a.artista)}"></option>`).join('');
    const form = $('#wiz-form');
    form.addEventListener('submit', (e) => { e.preventDefault(); runWizard(); });
    form.addEventListener('reset', () => { setTimeout(() => { $('#wiz-out').innerHTML = ''; }, 0); });
  }

  function findArtist(name) {
    const q = norm(name).trim(); if (!q) return null;
    let best = null;
    for (const a of D.artistas) {
      const n = norm(a.artista);
      if (n === q) return a;
      if (best === null && n.includes(q)) best = a;
    }
    return best;
  }

  const WORKS_BY_ART = (() => {
    const m = new Map();
    for (const o of D.obras) {
      if (!m.has(o.artista_id)) m.set(o.artista_id, []);
      m.get(o.artista_id).push(o);
    }
    const rank = (o) => (o.formato === 'album' ? 3 : o.formato === 'ep' ? 2 : 1);
    for (const arr of m.values()) arr.sort((x, y) => (rank(y) - rank(x)) || (y.p2026 - x.p2026) || (y.n - x.n));
    return m;
  })();

  function pickDisc(aid, formato) {
    const ws = WORKS_BY_ART.get(aid) || [];
    if (formato === 'album') return ws.find((o) => o.formato === 'album') || null;
    if (formato === 'ep') return ws.find((o) => o.formato === 'ep') || null;
    return ws.find((o) => o.formato === 'album' || o.formato === 'ep') || null;
  }

  function runWizard() {
    const tags = $$('#wiz-tags input:checked').map((i) => i.value);
    const formato = ($('input[name="wformato"]:checked') || {}).value || '';
    const fama = ($('input[name="wfama"]:checked') || {}).value || 'mix';
    const seed = findArtist($('#wiz-seed').value || '');
    const rel = seed ? (D.relacionados[seed.id] || []) : [];
    const relMap = new Map(rel.map((r) => [r.id, r]));
    const maxRel = rel.length ? rel[0].c : 1;
    const maxPArt = Math.max(0.01, ...D.artistas.map((a) => a.p2026 || 0));

    // candidatos: artistas con al menos un álbum/EP mencionado en listas 2026
    const cands = [];
    for (const a of D.artistas) {
      if (!(a.p2026 > 0)) continue;
      const disc = pickDisc(a.id, formato);
      if (!disc) continue;
      if (fama === 'joyas' && a.n > 4) continue;
      const atags = (a.tags && a.tags.length)
        ? a.tags
        : Array.from(new Set((WORKS_BY_ART.get(a.id) || []).flatMap((o) => o.tags || [])));
      let tagHits = [];
      let tagScore = 0.45;
      if (tags.length) {
        tagHits = atags.filter((t) => tags.includes(t));
        tagScore = tagHits.length / tags.length;
      }
      const pop = (a.p2026 || 0) / maxPArt;
      let fame = 0;
      if (fama === 'hits') fame = 45 * pop;
      else if (fama === 'mix') fame = 22 * pop;
      else fame = 30 * (1 - Math.min(1, a.n / 8));
      let seedBonus = 0, relC = 0;
      if (seed) {
        if (a.id === seed.id) seedBonus = 18;
        else if (relMap.has(a.id)) { relC = relMap.get(a.id).c; seedBonus = 22 * (relC / maxRel); }
      }
      const discBonus = 6 * ((disc.p2026 || 0) / maxPArt);
      cands.push({ a, disc, tagHits, relC, score: tagScore * 60 + fame + seedBonus + discBonus });
    }
    cands.sort((x, y) => (y.score - x.score) || (y.a.n - x.a.n));
    const picked = cands.slice(0, 12);

    const head = `<div class="wres"><h3>${tags.length ? 'Artistas y discos para tu gusto' : 'Artistas y discos más recomendados'}</h3>
      <p class="why">${tags.length ? 'Géneros: ' + esc(tags.join(', ')) + ' · ' : ''}${formato ? 'tipo: ' + esc(formato) + ' · ' : ''}fama: ${esc({ hits: 'solo lo más recomendado', mix: 'mezcla', joyas: 'joyas poco repetidas' }[fama])}${seed ? ' · parecido a ' + esc(seed.artista) : ''}</p>`;
    if (!picked.length) {
      $('#wiz-out').innerHTML = head + '<p class="empty">No hay resultados con esa combinación. Prueba con menos filtros.</p></div>';
      return;
    }
    const cards = picked.map((s, i) => {
      const a = s.a, o = s.disc;
      const why = [];
      if (s.tagHits.length) why.push(`<span class="why-chip">coincide: ${esc(s.tagHits.slice(0, 3).join(', '))}</span>`);
      why.push(`<span class="why-chip hot">${a.n} lista${a.n === 1 ? '' : 's'}</span>`);
      if (o.pos && o.pos.length) why.push(`<span class="why-chip">mejor puesto #${Math.min(...o.pos)}</span>`);
      if (s.relC) why.push(`<span class="why-chip">cerca de ${esc(seed.artista)} (${s.relC} listas en común)</span>`);
      if (seed && a.id === seed.id) why.push('<span class="why-chip">el artista que elegiste</span>');
      const links = [];
      if (o.dz && o.dz.url) links.push(`<a class="primary" href="${esc(o.dz.url)}" target="_blank" rel="noopener">Deezer</a>`);
      if (o.am && o.am.url) links.push(`<a class="primary" href="${esc(o.am.url)}" target="_blank" rel="noopener">Apple Music</a>`);
      if (o.yt && o.yt.url) links.push(`<a class="primary" href="${esc(o.yt.url)}" target="_blank" rel="noopener">YouTube</a>`);
      links.push(`<a href="${esc(o.search.spotify)}" target="_blank" rel="noopener">Spotify</a>`);
      links.push(`<a href="${esc(o.search.bandcamp)}" target="_blank" rel="noopener">Bandcamp</a>`);
      links.push(`<a href="${esc(o.search.rym)}" target="_blank" rel="noopener">RYM</a>`);
      const art = ART.get(a.id) || {};
      if (art.wiki && art.wiki.url) links.push(`<a href="${esc(art.wiki.url)}" target="_blank" rel="noopener">Wikipedia</a>`);
      if (art.mp && art.mp.url) links.push(`<a href="${esc(art.mp.url)}" target="_blank" rel="noopener">MúsicaPopular.cl</a>`);
      links.push(`<a href="#discos?obra=${encodeURIComponent(o.id)}">Ver ficha</a>`);
      const cover = o.dz && o.dz.cover
        ? `<img class="wcover" src="${esc(thumb(o.dz.cover))}" alt="" width="64" height="64" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
        : '';
      const otros = (WORKS_BY_ART.get(a.id) || [])
        .filter((x) => x.id !== o.id && (x.formato === 'album' || x.formato === 'ep') && x.p2026 > 0)
        .slice(0, 3).map((x) => esc(x.obra));
      return `<div class="wcard">
        <div class="n">${String(i + 1).padStart(2, '0')}</div>
        <div class="wbody">
          ${cover}
          <div class="wtxt">
            <h4>${esc(a.artista)}</h4>
            <p class="a">Disco: <b>${esc(o.obra)}</b>${o.anio ? ' (' + o.anio + ')' : ''} · ${esc(fmtLabel(o.formato))}</p>
            <div class="r">${why.join('')}</div>
            ${otros.length ? `<p class="wmore">También: ${otros.join(' · ')}</p>` : ''}
            <div class="links">${links.join('')}</div>
          </div>
        </div>
      </div>`;
    }).join('');
    $('#wiz-out').innerHTML = head + cards + '</div>';
  }

  // ---------- eventos de filtros ----------
  let tmr = null;
  const debounce = (fn, ms) => (...a) => { clearTimeout(tmr); tmr = setTimeout(() => fn(...a), ms); };

  $('#q').addEventListener('input', debounce((e) => { state.q = e.target.value; state.limit = PAGE; renderDiscos(); }, 120));
  $('#formato').addEventListener('change', (e) => { state.formato = e.target.value; state.limit = PAGE; renderDiscos(); });
  $('#orden').addEventListener('change', (e) => { state.orden = e.target.value; state.limit = PAGE; renderDiscos(); });
  $('#solo2026').addEventListener('change', (e) => { state.solo2026 = e.target.checked; state.limit = PAGE; renderDiscos(); });
  $('#anio').addEventListener('change', (e) => {
    state.anio = e.target.value; state.limit = PAGE;
    if (state.anio && state.anio !== '2026' && state.solo2026) {
      state.solo2026 = false; const ck = $('#solo2026'); if (ck) ck.checked = false;
    }
    renderDiscos();
  });
  $('#qa').addEventListener('input', debounce((e) => { state.qa = e.target.value; renderArtistas(); }, 120));
  $('#ql').addEventListener('input', debounce((e) => { state.ql = e.target.value; renderListas(); }, 120));

  // ---------- compartir y QR ----------
  $('#share-btn').addEventListener('click', () => shareLink(location.href, document.title));
  $('#qr-btn').addEventListener('click', () => showQr(location.href, 'Almanaque — Música chilena 2026'));
  $('#qr-close').addEventListener('click', () => $('#qr-dialog').close());
  $('#bc-close').addEventListener('click', () => $('#bc-dialog').close());
  $('#qr-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#qr-url').textContent); toast('Enlace copiado'); } catch (e) { /* nada */ }
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-bc]');
    if (b) { const o = D.obras.find((x) => x.id === b.dataset.bc); if (o && o.bc) showBc(o); return; }
    const s = e.target.closest('[data-share]');
    if (s) { const o = D.obras.find((x) => x.id === s.dataset.share); if (o) shareLink(workUrl(o.id), `${o.obra} — ${o.artista}`); return; }
    const q = e.target.closest('[data-qr]');
    if (q) { const o = D.obras.find((x) => x.id === q.dataset.qr); if (o) showQr(workUrl(o.id), `${o.obra} — ${o.artista}`); }
  });

  // ---------- arranque ----------
  buildAnioFilter();
  buildTagbar();
  buildWizard();
  renderDiscos();
  setView(location.hash.slice(1));
})();
