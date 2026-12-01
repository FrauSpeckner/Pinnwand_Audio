/* Pinnwand: Board + Karten-Seitenpanel */
(() => {
  const { el, fmt, fmtLong } = Audio_;
  const S = Store.state;
  const $ = s => document.querySelector(s);
  const boardEl = $('#board'), panelEl = $('#panel'), statusEl = $('#save-status'), toastEl = $('#toast');

  const ICON = {
    dots: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>',
    audio: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4h4l5 4V6L7 10H3zm13.5 2A4.5 4.5 0 0014 8v8a4.5 4.5 0 002.5-4zM14 3.2v2.1a7 7 0 010 13.4v2.1a9 9 0 000-17.6z"/></svg>',
    image: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 19V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2zM8.5 13.5l2.5 3 3.5-4.5 4.5 6H5l3.5-4.5z"/></svg>',
    video: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 10.5V7a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-3.5l4 4v-11l-4 4z"/></svg>',
    link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.9 12a3.1 3.1 0 013.1-3.1h4V7H7a5 5 0 000 10h4v-1.9H7A3.1 3.1 0 013.9 12zM8 13h8v-2H8v2zm9-6h-4v1.9h4a3.1 3.1 0 010 6.2h-4V17h4a5 5 0 000-10z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19a2 2 0 002 2h8a2 2 0 002-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>'
  };

  const me = () => Store.user();
  const isTeacher = () => me().role === 'Lehrkraft';
  const canRead = () => isTeacher() || S.settings.read;
  const avatar = (u, cls = '') => el('span', { class: 'avatar ' + cls, style: `background:${u.color}`, 'aria-hidden': 'true', text: u.initials });
  const plain = html => { const d = document.createElement('div'); d.innerHTML = html || ''; return d.textContent.trim(); };
  const ICON2 = {
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21l-1.5-1.4C5.4 15 2 11.9 2 8.1 2 5 4.4 2.6 7.5 2.6c1.7 0 3.4.8 4.5 2.1 1.1-1.3 2.8-2.1 4.5-2.1C19.6 2.6 22 5 22 8.1c0 3.800-3.400 6.900-8.500 11.500L12 21z"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 2H4a2 2 0 00-2 2v18l4-4h14a2 2 0 002-2V4a2 2 0 00-2-2z"/></svg>'
  };

  /* ---------- Modal ---------- */
  function modal({ title, wide, body, footer, returnFocus, onClose }) {
    const overlay = el('div', { class: 'overlay' });
    const dlg = el('div', { class: 'dialog' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'm-title' },
      el('div', { class: 'dialog-head' }, el('div', {}, el('h2', { id: 'm-title', text: title })),
        el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Dialog schließen', html: ICON.close, onclick: close })),
      el('div', { class: 'dialog-body' }, body, footer ? el('div', { class: 'btn-row' }, footer) : null));
    overlay.append(dlg); document.body.append(overlay); document.body.classList.add('modal-open');
    function close() {
      document.removeEventListener('keydown', key, true); overlay.remove(); document.body.classList.remove('modal-open');
      onClose?.(); if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    }
    function key(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      if (e.key !== 'Tab') return;
      const f = [...dlg.querySelectorAll('button, input, textarea, [contenteditable=true], [tabindex]:not([tabindex="-1"])')].filter(n => !n.disabled && n.offsetParent !== null);
      if (!f.length) return;
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
    document.addEventListener('keydown', key, true);
    overlay.addEventListener('mousedown', e => { if (e.target === overlay) close(); });
    return { dlg, close };
  }

  /* ---------- Status, Toast ---------- */
  Store.onStatus(s => {
    statusEl.textContent = s === 'saving' ? 'Speichern …' : s === 'error' ? 'Speichern fehlgeschlagen (Speicher voll?)' : 'Alle Änderungen wurden gespeichert';
    statusEl.classList.toggle('err', s === 'error');
  });
  let toastTimer;
  function toast(msg, action) {
    clearTimeout(toastTimer);
    toastEl.replaceChildren(el('span', { text: msg }));
    if (action) toastEl.append(el('button', { type: 'button', class: 'toast-action', text: action.label, onclick: () => { action.fn(); toastEl.hidden = true; } }));
    toastEl.hidden = false;
    toastTimer = setTimeout(() => { toastEl.hidden = true; action?.expire?.(); }, action ? 7000 : 3500);
  }

  /* ---------- Popup-Menü ---------- */
  let openMenu = null;
  function closeMenu(focusBack = true) {
    if (!openMenu) return;
    openMenu.node.remove(); openMenu.anchor.setAttribute('aria-expanded', 'false');
    if (focusBack) openMenu.anchor.focus();
    openMenu = null;
  }
  function menu(anchor, items) {
    if (openMenu && openMenu.anchor === anchor) return closeMenu();
    closeMenu(false);
    const node = el('div', { class: 'menu', role: 'menu' }, items.map(it => it.head ? el('div', { class: 'menu-head', role: 'presentation', text: it.head }) : el('button', { type: 'button', role: 'menuitem', class: (it.danger ? 'danger ' : '') + (it.current ? 'current' : ''), onclick: () => { closeMenu(false); it.fn(); } }, it.icon || null, it.label)));
    document.body.append(node);
    const r = anchor.getBoundingClientRect();
    node.style.top = r.bottom + 4 + window.scrollY + 'px';
    node.style.left = Math.max(8, Math.min(r.right - node.offsetWidth, innerWidth - node.offsetWidth - 8)) + window.scrollX + 'px';
    anchor.setAttribute('aria-expanded', 'true');
    openMenu = { node, anchor };
    node.querySelector('button').focus();
    node.addEventListener('keydown', e => {
      const b = [...node.querySelectorAll('button')], i = b.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); b[(i + 1) % b.length].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); b[(i - 1 + b.length) % b.length].focus(); }
      if (e.key === 'Escape') { e.stopPropagation(); closeMenu(); }
      if (e.key === 'Tab') closeMenu(false);
    });
  }
  document.addEventListener('mousedown', e => { if (openMenu && !openMenu.node.contains(e.target) && !openMenu.anchor.contains(e.target)) closeMenu(false); });

  /* ---------- Inline-Umbenennen ---------- */
  function rename(node, value, cls, commit) {
    const input = el('input', { class: cls, value, 'aria-label': 'Name bearbeiten', maxlength: 80 });
    node.replaceWith(input); input.focus(); input.select();
    let done = false;
    const end = ok => { if (done) return; done = true; commit(ok && input.value.trim() ? input.value.trim() : value); };
    input.onblur = () => end(true);
    input.onkeydown = e => { if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); };
  }

  /* ---------- Board ---------- */
  let activeId = null, focusAfter = null;

  function render() {
    $('#board-title').value = S.title;
    $('#board-title').disabled = !isTeacher();
    renderUser();
    if (!canRead()) {
      boardEl.replaceChildren(el('div', { class: 'locked' }, el('h2', { text: 'Diese Pinnwand ist noch nicht freigegeben' }), el('p', { text: 'Deine Lehrkraft hat die Leserechte für Schülerinnen und Schüler noch nicht aktiviert.' })));
      return;
    }
    $('#share-btn').hidden = !isTeacher();
    boardEl.replaceChildren(...S.columns.map(columnEl));
    if (isTeacher()) boardEl.append(el('div', { class: 'col-add' }, el('button', { class: 'btn gold', type: 'button', id: 'add-col', html: ICON.plus + '<span>Neue Spalte</span>', onclick: addColumn })));
    if (focusAfter) { const t = document.querySelector(focusAfter); if (t) t.focus(); focusAfter = null; }
  }

  function badge(card) {
    if (!card.audio) return null;
    return el('span', { class: 'badge', title: 'Enthält Audio', 'aria-label': `Enthält Audio, Dauer ${fmtLong(card.audio.duration)}` },
      el('span', { html: ICON.audio }), el('span', { 'aria-hidden': 'true', text: fmt(card.audio.duration) }));
  }

  function authorChip(card) {
    const u = Store.userById(card.author);
    return el('span', { class: 'stat', title: `Erstellt von ${u.name}`, 'aria-label': `Erstellt von ${u.name}` }, avatar(u, 'sm'), u.role === 'Lehrkraft' ? null : el('span', { 'aria-hidden': 'true', text: u.name }));
  }
  function stats(card) {
    const likes = S.settings.likes && card.likes.length, cm = S.settings.comments && card.comments.length;
    if (!likes && !cm) return null;
    return el('span', { class: 'card-meta' },
      likes ? el('span', { class: 'stat', 'aria-label': `${likes} Likes`, html: ICON2.heart + `<span aria-hidden="true">${likes}</span>` }) : null,
      cm ? el('span', { class: 'stat', 'aria-label': `${cm} Kommentare`, html: ICON2.chat + `<span aria-hidden="true">${cm}</span>` }) : null);
  }

  const kids = () => Store.USERS.filter(u => u.role !== 'Lehrkraft');
  const doneBy = (card, id) => card.recordings.some(x => x.user === id);
  function subStat(card) {
    if (!card.sub.on) return null;
    const m = me(), n = kids().filter(u => doneBy(card, u.id)).length;
    const txt = isTeacher() ? `Abgabe ${n}/${kids().length}` : doneBy(card, m.id) ? '✔ Abgegeben' : 'Abgabe offen';
    return el('span', { class: 'stat sub' + (!isTeacher() && doneBy(card, m.id) ? ' done' : ''), text: txt });
  }

  function cardEl(col, card) {
    const open = el('button', { class: 'card-open', type: 'button', 'data-card': card.id, onclick: () => openPanel(card.id) },
      el('span', { class: 'card-title', text: card.title || 'Ohne Titel' }),
      el('span', { class: 'card-meta' }, authorChip(card), badge(card), subStat(card), stats(card)));
    const more = el('button', { class: 'icon-btn sm', type: 'button', 'aria-label': `Menü für Karte ${card.title || 'Ohne Titel'}`, 'aria-haspopup': 'menu', 'aria-expanded': 'false', html: ICON.dots });
    more.onclick = () => menu(more, [
      { label: 'Öffnen', fn: () => openPanel(card.id) },
      { label: 'Löschen', danger: true, fn: () => deleteCard(card.id) }
    ]);
    return el('li', { class: 'card' + (card.id === activeId ? ' active' : ''), 'aria-current': card.id === activeId ? 'true' : null }, open, isTeacher() ? more : null);
  }

  const WIDTHS = { s: 230, m: 290, l: 400 };
  const WLABEL = { s: 'Schmal', m: 'Mittel', l: 'Breit' };

  function columnEl(col) {
    const h = el('h2', { class: 'col-title', tabindex: 0, role: 'button', 'aria-label': `Spalte ${col.title} umbenennen`, text: col.title });
    const doRename = () => rename(h, col.title, 'col-title-input', v => { col.title = v; Store.save(); focusAfter = `[data-col="${col.id}"] .col-title`; render(); });
    if (isTeacher()) { h.onclick = doRename; h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doRename(); } }; }
    else { h.removeAttribute('role'); h.removeAttribute('tabindex'); h.setAttribute('aria-label', col.title); h.style.cursor = 'default'; }
    const more = el('button', { class: 'icon-btn sm', type: 'button', 'aria-label': `Menü für Spalte ${col.title}`, 'aria-haspopup': 'menu', 'aria-expanded': 'false', html: ICON.dots });
    more.onclick = () => menu(more, [
      { label: 'Umbenennen', fn: doRename },
      { head: 'Spaltenbreite' },
      ...Object.keys(WIDTHS).map(k => ({ label: WLABEL[k], current: (col.width || S.settings.colWidth) === k, fn: () => { col.width = k; Store.save(); focusAfter = `[data-col="${col.id}"] .col-title`; render(); } })),
      { label: 'Spalte löschen', danger: true, fn: () => deleteColumn(col) }
    ]);
    const list = el('ul', { class: 'cards', 'aria-label': `Karten in ${col.title}` }, col.cards.map(c => cardEl(col, c)));
    const w = WIDTHS[col.width || S.settings.colWidth] || WIDTHS.m;
    return el('section', { class: 'column', style: `--cw:${w}px`, 'data-col': col.id, 'aria-label': `Spalte ${col.title}` },
      el('div', { class: 'col-head' }, h, isTeacher() ? more : null), list,
      isTeacher() ? el('button', { class: 'add-card', type: 'button', html: ICON.plus + '<span>Neue Karte</span>', onclick: () => addCard(col) }) : null);
  }

  function addColumn() {
    const col = { id: Store.uid(), title: 'Neue Spalte', cards: [] };
    S.columns.push(col); Store.save(); focusAfter = `[data-col="${col.id}"] .col-title`; render();
    boardEl.scrollLeft = boardEl.scrollWidth;
    document.querySelector(`[data-col="${col.id}"] .col-title`).click();
  }
  function deleteColumn(col) {
    if (col.cards.length && !confirm(`Spalte „${col.title}“ mit ${col.cards.length} Karte(n) wirklich löschen?`)) return;
    col.cards.forEach(c => { if (c.audio?.blobId) Store.delBlob(c.audio.blobId); if (c.id === activeId) closePanel(false); });
    S.columns.splice(S.columns.indexOf(col), 1); Store.save(); render();
  }
  function addCard(col) {
    const card = { id: Store.uid(), title: '', html: '', author: me().id, likes: [], comments: [], recordings: [], sub: { on: false, types: ['audio'], vis: 'own', peer: false } };
    col.cards.push(card); Store.save(); render(); openPanel(card.id, true);
  }
  function deleteCard(id) {
    const f = Store.findCard(id); if (!f) return;
    if (!confirm(`Karte „${f.card.title || 'Ohne Titel'}“ wirklich löschen?`)) return;
    if (f.card.audio?.blobId) Store.delBlob(f.card.audio.blobId);
    f.col.cards.splice(f.col.cards.indexOf(f.card), 1);
    if (id === activeId) closePanel(false);
    Store.save(); render();
  }

  $('#board-title').addEventListener('input', e => { S.title = e.target.value; Store.save(); });
  $('#board-title').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });

  /* ---------- Panel ---------- */
  let player = null, objUrl = null, editMode = true, lastTrigger = null;

  let recStuff = [];
  function cleanupRecs() { recStuff.forEach(r => { r.player?.destroy(); r.url && URL.revokeObjectURL(r.url); }); recStuff = []; }

  function teardownPlayer() {
    cleanupRecs();
    player?.destroy(); player = null;
    if (objUrl) { URL.revokeObjectURL(objUrl); objUrl = null; }
  }

  function openPanel(id, focusTitle) {
    const f = Store.findCard(id); if (!f) return;
    lastTrigger = document.querySelector(`[data-card="${id}"]`) || lastTrigger;
    activeId = id; editMode = true;
    document.body.classList.add('panel-open');
    renderPanel();
    render();
    panelEl.hidden = false;
    (focusTitle ? $('#card-title') : $('#panel-close')).focus();
    const c = f.card;
    if (autoRec(c)) setTimeout(() => $('#sub-open-audio')?.click(), 50);
  }

  function closePanel(returnFocus = true) {
    teardownPlayer();
    const id = activeId; activeId = null;
    panelEl.hidden = true; panelEl.replaceChildren();
    document.body.classList.remove('panel-open');
    render();
    if (returnFocus && id) document.querySelector(`[data-card="${id}"]`)?.focus();
  }

  const canEdit = () => isTeacher() && editMode;

  function mediaBtn(icon, label, fn, cls = '') {
    return el('button', { class: 'media-btn ' + cls, type: 'button', 'aria-label': label, onclick: fn, disabled: !canEdit() },
      el('span', { html: icon }), el('span', { class: 'media-label', text: label }));
  }

  async function renderPanel() {
    teardownPlayer();
    const f = Store.findCard(activeId); if (!f) return;
    const { col, card } = f;
    const dis = !canEdit();

    const title = el('input', { id: 'card-title', class: 'input', value: card.title, maxlength: 120, placeholder: 'Titel der Karte', disabled: dis });
    title.oninput = () => { card.title = title.value; Store.save(); const t = document.querySelector(`[data-card="${card.id}"] .card-title`); if (t) t.textContent = card.title || 'Ohne Titel'; };

    const toggle = el('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(editMode), 'aria-label': 'Bearbeitungsmodus' }, el('span', { class: 'knob' }));
    toggle.onclick = () => { editMode = !editMode; renderPanel(); $('.switch').focus(); };

    const audioArea = el('div', { id: 'audio-area' });
    const media = el('div', { class: 'media-row', role: 'group', 'aria-label': 'Medien hinzufügen' },
      mediaBtn(ICON.image, 'Bild', () => toast('„Bild“ ist in diesem Prototyp nicht klickbar.')),
      mediaBtn(ICON.video, 'Video', () => toast('„Video“ ist in diesem Prototyp nicht klickbar.')),
      mediaBtn(ICON.link, 'Link', () => toast('„Link“ ist in diesem Prototyp nicht klickbar.')),
      (() => { const b = mediaBtn(ICON.audio, 'Audio', () => addAudio(b), 'audio-btn' + (card.audio ? ' has' : '')); if (card.audio) b.setAttribute('aria-label', 'Audio ersetzen'); b.id = 'audio-open'; return b; })());

    const descBtn = el('button', { class: 'desc-preview', type: 'button', id: 'desc-preview', 'aria-label': 'Beschreibung öffnen' });
    const paintDesc = () => {
      const t = plain(card.html);
      descBtn.classList.toggle('empty', !t);
      descBtn.innerHTML = t ? card.html : (canEdit() ? 'Noch keine Beschreibung. Klicke hier, um Auftrag oder Lesetext zu schreiben.' : 'Keine Beschreibung vorhanden.');
    };
    paintDesc();
    const openDesc = () => openDescription(card, descBtn, paintDesc);
    descBtn.onclick = openDesc;
    const infoBtn = el('button', { class: 'info-btn', type: 'button', 'aria-label': canEdit() ? 'Beschreibung lesen und bearbeiten' : 'Beschreibung lesen', title: 'Beschreibung', text: 'i', onclick: openDesc });
    const interact = el('div', { class: 'interact' });
    const subRow = isTeacher() ? subSettings(card) : null;

    panelEl.replaceChildren(...[
      el('div', { class: 'panel-top' },
        el('button', { id: 'panel-close', class: 'icon-btn', type: 'button', 'aria-label': 'Karte schließen', html: ICON.close, onclick: () => closePanel() }),
        el('div', { class: 'panel-col', text: col.title }),
        el('span', { class: 'spacer' }),
        isTeacher() ? el('span', { class: 'switch-label', text: 'Bearbeitungsmodus' }) : null, isTeacher() ? toggle : null,
        isTeacher() ? el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Karte löschen', html: ICON.trash, onclick: () => deleteCard(card.id) }) : null),
      isTeacher() ? authorRow(card) : null,
      !isTeacher() ? el('div', { class: 'panel-body student' },
        el('h2', { class: 's-title', text: card.title || 'Ohne Titel' }),
        el('div', { class: 'task-box' }, el('div', { class: 'tiny', text: 'Auftrag' }),
          plain(card.html) ? el('div', { class: 'reading', tabindex: '0', html: card.html }) : el('p', { class: 'muted', text: 'Zu dieser Karte gibt es keinen Auftrag.' })),
        audioArea, interact) :
      el('div', { class: 'panel-body' },
        el('label', { for: 'card-title', class: 'label', text: 'Titel' }), title,
        isTeacher() || card.audio ? el('div', { class: 'label', id: 'media-label', text: 'Medien' }) : null, isTeacher() ? media : null, audioArea,
        el('div', { class: 'label-row' }, el('span', { class: 'label', text: 'Beschreibung' }), infoBtn), descBtn,
        subRow, interact),
      el('div', { class: 'panel-foot' }, el('button', { class: 'btn', type: 'button', text: 'Schließen', onclick: () => closePanel() }))].filter(Boolean));
    panelEl.setAttribute('role', 'complementary');
    panelEl.setAttribute('aria-label', 'Karte bearbeiten');

    renderInteract(card, interact);
    await renderAudio(card, audioArea, dis);
    if (!isTeacher() && !card.audio?.alt) audioArea.querySelectorAll('#audio-alt, label[for="audio-alt"], #alt-hint').forEach(n => n.remove());
  }

  function subSettings(card) {
    const sub = card.sub;
    const again = (focusSel) => { Store.save(); renderPanel().then(() => $(focusSel)?.focus()); render(); };
    const sw = (id, on, label, desc, fn, disabled) => {
      const b = el('button', { class: 'switch', type: 'button', role: 'switch', id, 'aria-checked': String(on), 'aria-labelledby': id + '-l', disabled: !!disabled }, el('span', { class: 'knob' }));
      b.onclick = fn;
      return el('div', { class: 'setting' }, el('div', { class: 'grow' }, el('strong', { id: id + '-l', text: label }), el('span', { text: desc })), b);
    };
    const wrap = el('div', { class: 'submit-box' },
      sw('sw-submit', sub.on, 'Abgabe einsammeln', 'Schüler/innen geben auf dieser Karte etwas ab, und du gibst direkt Rückmeldung.', () => { sub.on = !sub.on; again('#sw-submit'); }));
    if (sub.on) {
      wrap.append(el('div', { class: 'label', id: 'st-label', text: 'Was dürfen sie abgeben?' }),
        el('div', { class: 'chips big', role: 'group', 'aria-labelledby': 'st-label' }, Object.keys(TYPES).map(ty => {
          const on = sub.types.includes(ty);
          return el('button', { type: 'button', class: 'chip type', id: 'st-' + ty, 'aria-pressed': String(on), html: TYPES[ty].icon() + `<span>${TYPES[ty].label}</span>`,
            onclick: () => { if (on && sub.types.length === 1) { toast('Mindestens eine Art muss ausgewählt sein.'); return; } sub.types = on ? sub.types.filter(x => x !== ty) : Object.keys(TYPES).filter(x => x === ty || sub.types.includes(x)); again('#st-' + ty); } });
        })),
        el('div', { class: 'label', id: 'sv-label', text: 'Wer sieht die Abgaben?' }),
        el('div', { class: 'seg', role: 'radiogroup', 'aria-labelledby': 'sv-label' }, [['own', 'Nur die eigene'], ['all', 'Alle in der Klasse']].map(([v, l]) =>
          el('button', { type: 'button', role: 'radio', id: 'sv-' + v, 'aria-checked': String(sub.vis === v), text: l, onclick: () => { sub.vis = v; if (v === 'own') sub.peer = false; again('#sv-' + v); } }))),
        sw('sw-peer', sub.peer, 'Gegenseitig bewerten', sub.vis === 'all' ? 'Schüler/innen können bei anderen Abgaben ein Herz und einen kurzen Kommentar geben.' : 'Nur möglich, wenn alle Abgaben sichtbar sind.', () => { sub.peer = !sub.peer; again('#sw-peer'); }, sub.vis !== 'all'));
    }
    return wrap;
  }

  function authorRow(card) {
    const u = Store.userById(card.author), m = me();
    return el('div', { class: 'author-row' }, avatar(u),
      el('div', {}, u.role === 'Lehrkraft' ? null : el('div', {}, (u.role === 'Lehrkraft' ? null : el('b', { text: u.name }))), el('small', { text: 'Erstellt von' })),
      el('span', { class: 'role', text: u.role }));
  }

  function openDescription(card, trigger, done) {
    const edit = canEdit();
    let body, ed;
    if (edit) {
      ed = el('div', { id: 'card-body', class: 'editor-body', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Auftrag oder Lesetext', html: card.html });
      ed.oninput = () => { card.html = ed.innerHTML; Store.save(); };
      body = el('div', {},
        el('p', { class: 'muted', text: 'Dieser Text (Auftrag oder Lesetext) wird den Schülerinnen und Schülern angezeigt, auch beim Aufnehmen.' }),
        el('div', { class: 'editor', style: 'margin-top:12px' },
          el('div', { class: 'toolbar', role: 'toolbar', 'aria-label': 'Textformatierung' },
            [['bold', '<b>B</b>', 'Fett'], ['italic', '<i>I</i>', 'Kursiv'], ['underline', '<u>U</u>', 'Unterstrichen'], ['insertUnorderedList', '• Liste', 'Aufzählung'], ['insertOrderedList', '1. Liste', 'Nummerierte Liste']]
              .map(([cmd, h, l]) => el('button', { type: 'button', class: 'tb', 'aria-label': l, title: l, html: h, onmousedown: e => e.preventDefault(), onclick: () => { document.execCommand(cmd); ed.focus(); } }))),
          ed));
    } else {
      body = el('div', { class: 'reading', tabindex: '0', 'aria-label': 'Auftrag', html: plain(card.html) ? card.html : '<p>Keine Beschreibung vorhanden.</p>' });
    }
    const m = modal({ title: card.title ? `Auftrag: ${card.title}` : 'Auftrag / Beschreibung', wide: true, body, returnFocus: trigger, onClose: done,
      footer: el('button', { class: 'btn primary', type: 'button', text: 'Fertig', onclick: () => m.close() }) });
    (ed || body).focus();
  }

  const TYPES = {
    audio: { label: 'Audio', kid: 'Sprechen', icon: () => ICON.audio },
    video: { label: 'Video', kid: 'Video', icon: () => ICON.video, accept: 'video/*', max: 60 },
    image: { label: 'Bild', kid: 'Foto', icon: () => ICON.image, accept: 'image/*', max: 20 },
    file: { label: 'Datei', kid: 'Datei', icon: () => ICON.link, accept: '', max: 30 }
  };
  const when = ts => new Date(ts).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const bytes = n => n > 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
  const autoRec = c => !isTeacher() && c.sub.on && c.sub.types.length === 1 && c.sub.types[0] === 'audio' && !doneBy(c, me().id);

  async function fillContent(s, holder) {
    const blob = await Store.getBlob(s.blobId);
    if (!blob || !holder.isConnected) return;
    const url = URL.createObjectURL(blob);
    if (s.type === 'audio' || !s.type) {
      const pl = Audio_.createPlayer(url, { duration: s.duration, label: 'Audio-Abgabe' });
      recStuff.push({ url, player: pl }); holder.append(pl.node);
    } else {
      recStuff.push({ url });
      if (s.type === 'video') { const v = el('video', { class: 'sub-media', 'aria-label': 'Video-Abgabe', src: url }); v.controls = true; v.setAttribute('playsinline', ''); holder.append(v); }
      else if (s.type === 'image') holder.append(el('img', { class: 'sub-media', src: url, alt: 'Bild-Abgabe von ' + Store.userById(s.user).name }));
      else holder.append(el('a', { class: 'file-link', href: url, download: s.name || 'datei', text: `📎 ${s.name || 'Datei'} (${bytes(blob.size)})` }));
    }
  }

  function subItem(card, s, box) {
    const m = me(), u = Store.userById(s.user), own = s.user === m.id, t = isTeacher();
    const holder = el('div', { class: 'sub-content' });
    fillContent(s, holder);
    const refresh = () => { Store.save(); renderInteract(card, box); render(); };
    const li = el('li', { class: 'comment sub-item' }, avatar(u), el('div', { class: 'comment-body' },
      el('b', { text: own && !t ? 'Du' : u.name }), el('small', { text: `${TYPES[s.type || 'audio'].label} · ${when(s.ts)}` }),
      t || own ? el('button', { class: 'x-btn', type: 'button', html: ICON.close, title: 'Abgabe löschen', 'aria-label': `Abgabe von ${u.name} löschen`,
        onclick: () => { Store.delBlob(s.blobId); card.recordings = card.recordings.filter(x => x !== s); refresh(); } }) : null,
      holder));
    const body = li.querySelector('.comment-body');
    if (t) {
      const ta = el('textarea', { class: 'input', rows: 2, maxlength: 500, id: 'fb-' + s.id, placeholder: 'Rückmeldung an ' + u.name + ' …' });
      ta.value = s.feedback || '';
      ta.oninput = () => { s.feedback = ta.value; Store.save(); };
      const quick = ['⭐ Super!', '👍 Gut gemacht', '🔁 Versuch es nochmal'].map(q => el('button', { type: 'button', class: 'chip', text: q, onclick: () => { ta.value = q; ta.oninput(); ta.focus(); } }));
      body.append(el('label', { class: 'label', for: 'fb-' + s.id, text: 'Rückmeldung' }), el('div', { class: 'chips' }, quick), ta);
    } else if (own && s.feedback) {
      body.append(el('div', { class: 'feedback', role: 'status' }, el('b', { text: 'Rückmeldung von deiner Lehrkraft' }), el('p', { text: s.feedback })));
    }
    if (card.sub.peer) {
      s.likes = s.likes || []; s.comments = s.comments || [];
      const liked = s.likes.includes(m.id);
      const lb = el('button', { class: 'like-btn sm', type: 'button', 'aria-pressed': String(liked), disabled: own && !t, 'aria-label': `Gefällt mir, ${s.likes.length}`, html: ICON2.heart + `<span>${s.likes.length}</span>`,
        onclick: () => { s.likes = liked ? s.likes.filter(i => i !== m.id) : [...s.likes, m.id]; refresh(); } });
      body.append(el('div', { class: 'peer' }, lb));
      if (s.comments.length) body.append(el('ul', { class: 'peer-comments' }, s.comments.map(c => el('li', {}, el('b', { text: (Store.userById(c.user).role === 'Lehrkraft' ? 'DS' : Store.userById(c.user).name) + ': ' }), c.text,
        t || c.user === m.id ? el('button', { class: 'link-btn', type: 'button', text: 'Löschen', 'aria-label': 'Kommentar löschen', onclick: () => { s.comments = s.comments.filter(x => x !== c); refresh(); } }) : null))));
      if (!own || t) {
        const inp = el('input', { class: 'input', maxlength: 200, 'aria-label': 'Kurzer Kommentar zur Abgabe', placeholder: 'Schreibe etwas Nettes …' });
        const f = el('form', { class: 'comment-form' }, inp, el('button', { class: 'btn', type: 'submit', text: 'Senden' }));
        f.onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if (!v) return; s.comments.push({ id: Store.uid(), user: m.id, text: v, ts: Date.now() }); refresh(); };
        body.append(f);
      }
    }
    return li;
  }

  function submitFile(type, card, box, trigger) {
    const T = TYPES[type], m = me();
    let file = null;
    const input = el('input', { type: 'file', class: 'sr-only', id: 'sub-file', tabindex: '-1' });
    if (T.accept) input.accept = T.accept;
    const msg = el('p', { class: 'field-error', role: 'alert', hidden: true });
    const prev = el('div', { class: 'sub-preview' });
    const pick = el('button', { class: 'btn big', type: 'button', html: T[type === 'image' ? 'icon' : 'icon'](), onclick: () => input.click() }, el('span', { text: `${T.label} auswählen` }));
    const send = el('button', { class: 'btn primary big', type: 'button', text: 'Abgeben', disabled: true });
    const hint = type === 'video' ? 'Nimm ein Video auf oder wähle eins aus.' : type === 'image' ? 'Mache ein Foto oder wähle ein Bild aus.' : 'Wähle eine Datei von deinem Gerät.';
    const M = modal({ title: `${T.label} abgeben`, returnFocus: trigger,
      body: el('div', { class: 'sub-dialog' }, el('p', { class: 'muted', text: hint }), pick, input, msg, prev),
      footer: send });
    input.onchange = () => {
      const f = input.files[0]; if (!f) return;
      msg.hidden = true; prev.replaceChildren(); file = null; send.disabled = true;
      if (type === 'image' && !/^image\//.test(f.type)) { msg.textContent = 'Das ist kein Bild. Bitte wähle ein Foto oder Bild.'; msg.hidden = false; return; }
      if (type === 'video' && !/^video\//.test(f.type)) { msg.textContent = 'Das ist kein Video. Bitte wähle ein Video.'; msg.hidden = false; return; }
      if (f.size > T.max * 1e6) { msg.textContent = `Die Datei ist zu groß (${bytes(f.size)}). Erlaubt sind ${T.max} MB.`; msg.hidden = false; return; }
      file = f; send.disabled = false;
      const u = URL.createObjectURL(f);
      if (type === 'image') prev.append(el('img', { class: 'sub-media', src: u, alt: 'Vorschau deines Bildes' }));
      else if (type === 'video') { const v = el('video', { class: 'sub-media', src: u, 'aria-label': 'Vorschau deines Videos' }); v.controls = true; v.setAttribute('playsinline', ''); prev.append(v); }
      else prev.append(el('p', { class: 'file-link', text: `📎 ${f.name} (${bytes(f.size)})` }));
      send.focus();
    };
    send.onclick = async () => {
      if (!file) return;
      await saveSub(card, { type, blob: file, name: file.name, mime: file.type });
      M.close(); renderInteract(card, box); render(); toast('Abgegeben! 🎉'); document.getElementById('sub-open-' + type)?.focus();
    };
    pick.focus();
  }

  async function saveSub(card, res) {
    const m = me(), id = Store.uid();
    await Store.putBlob(id, res.blob);
    card.recordings.filter(x => x.user === m.id).forEach(x => Store.delBlob(x.blobId));
    card.recordings = card.recordings.filter(x => x.user !== m.id);
    card.recordings.push({ id: Store.uid(), user: m.id, type: res.type, blobId: id, name: res.name, mime: res.mime, duration: res.duration, ts: Date.now(), likes: [], comments: [] });
    Store.save();
  }

  function renderRecordings(card, box) {
    const m = me(), t = isTeacher(), sub = card.sub;
    const mine = card.recordings.find(x => x.user === m.id);
    const visible = t || sub.vis === 'all' ? card.recordings : card.recordings.filter(x => x.user === m.id);
    const done = kids().filter(u => doneBy(card, u.id)).length;
    box.append(el('div', { class: 'label', id: 'rc-label', text: t ? `Abgaben (${done} von ${kids().length})` : sub.vis === 'all' ? `Abgaben der Klasse (${card.recordings.length})` : 'Deine Abgabe' }));
    if (t && sub.on) {
      const open = kids().filter(u => !doneBy(card, u.id)).map(u => u.name);
      if (open.length) box.append(el('p', { class: 'muted', text: 'Noch offen: ' + open.join(', ') }));
    }
    if (!t && sub.on) {
      if (mine) box.append(el('div', { class: 'done-note', role: 'status', text: '✔ Abgegeben – du kannst sie dir nochmal ansehen.' }));
      const pick = type => (ev) => {
        const b = ev.currentTarget;
        if (type === 'audio') Audio_.openDialog({ recordOnly: true, submit: true, returnFocus: b, readingText: plain(card.html) ? card.html : '',
          onSelect: async res => { await saveSub(card, { type: 'audio', blob: res.blob, duration: res.duration, mime: res.mime, name: 'Aufnahme' }); renderInteract(card, box); render(); toast('Abgegeben! 🎉'); document.getElementById('sub-open-audio')?.focus(); } });
        else submitFile(type, card, box, b);
      };
      box.append(el('div', { class: 'sub-buttons', role: 'group', 'aria-label': mine ? 'Nochmal abgeben' : 'Abgabe auswählen' },
        sub.types.map(ty => { const b = el('button', { class: 'sub-btn', type: 'button', id: 'sub-open-' + ty, html: TYPES[ty].icon() }, el('span', { text: mine ? TYPES[ty].kid + ' neu' : TYPES[ty].kid })); b.onclick = pick(ty); return b; })));
    }
    if (visible.length) box.append(el('ul', { class: 'rec-list', 'aria-labelledby': 'rc-label' }, visible.map(x => subItem(card, x, box))));
  }

  function renderInteract(card, box) {
    cleanupRecs();
    box.replaceChildren();
    const { likes, comments } = S.settings;
    const m = me();
    const showRec = card.sub.on || card.recordings.length;
    if (!likes && !comments && !showRec) { box.hidden = true; return; }
    box.hidden = false;
    if (showRec) renderRecordings(card, box);
    if (likes) {
      const liked = card.likes.includes(m.id);
      const b = el('button', { class: 'like-btn', type: 'button', 'aria-pressed': String(liked), 'aria-label': `Gefällt mir, ${card.likes.length} Likes`, html: ICON2.heart + `<span>${card.likes.length}</span>` });
      b.onclick = () => {
        card.likes = liked ? card.likes.filter(i => i !== m.id) : [...card.likes, m.id];
        Store.save(); renderInteract(card, box); render(); box.querySelector('.like-btn').focus();
      };
      box.append(b);
    }
    if (comments) {
      box.append(el('div', { class: 'label', id: 'cm-label', text: `Kommentare (${card.comments.length})` }));
      box.append(el('ul', { class: 'comments', 'aria-labelledby': 'cm-label' }, card.comments.map(c => {
        const u = Store.userById(c.user);
        return el('li', { class: 'comment' }, avatar(u),
          el('div', { class: 'comment-body' }, (u.role === 'Lehrkraft' ? null : el('b', { text: u.name })), el('small', { text: new Date(c.ts).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) }),
            isTeacher() || c.user === m.id ? el('button', { class: 'link-btn', type: 'button', 'aria-label': 'Kommentar löschen', text: 'Löschen', onclick: () => { card.comments = card.comments.filter(x => x !== c); Store.save(); renderInteract(card, box); render(); } }) : null,
            el('div', { text: c.text })));
      })));
      const ta = el('textarea', { class: 'input', rows: 2, maxlength: 500, 'aria-label': 'Neuer Kommentar', placeholder: `Kommentieren als ${m.name} …` });
      const send = el('button', { class: 'btn primary', type: 'submit', text: 'Senden' });
      const form = el('form', { class: 'comment-form' }, ta, send);
      form.onsubmit = e => {
        e.preventDefault();
        const t = ta.value.trim(); if (!t) { ta.focus(); return; }
        card.comments.push({ id: Store.uid(), user: m.id, text: t, ts: Date.now() });
        Store.save(); renderInteract(card, box); render(); box.querySelector('textarea').focus();
      };
      box.append(form);
    }
  }

  async function renderAudio(card, area, dis) {
    area.replaceChildren();
    const a = card.audio;
    if (!a) {
      if (!dis) area.append(el('p', { class: 'empty-audio', text: 'Noch kein Audio. Klicke auf „Audio“, um aufzunehmen, hochzuladen oder einen Link einzufügen.' }));
      return;
    }
    let src = a.url;
    if (a.blobId) {
      const blob = await Store.getBlob(a.blobId);
      if (activeId !== card.id) return;
      if (!blob) { area.append(el('p', { class: 'field-error', role: 'alert', text: 'Die Audio-Datei ist auf diesem Gerät nicht mehr vorhanden. Bitte ersetze sie.' })); }
      else { objUrl = URL.createObjectURL(blob); src = objUrl; }
    }
    const caption = el('input', { class: 'input', value: a.name, maxlength: 80, 'aria-label': 'Beschriftung des Audios', disabled: dis });
    caption.oninput = () => { a.name = caption.value; Store.save(); };
    const alt = el('textarea', { class: 'input', rows: 3, id: 'audio-alt', disabled: dis, placeholder: 'Worum geht es im Audio? Oder: Text des Gesprochenen eintragen.', 'aria-describedby': 'alt-hint' });
    alt.value = a.alt || '';
    alt.oninput = () => { a.alt = alt.value; Store.save(); };

    const card_ = el('div', { class: 'audio-card' },
      el('div', { class: 'audio-head' },
        el('span', { class: 'audio-ico', html: ICON.audio }),
        el('div', { class: 'grow' }, el('div', { class: 'tiny', text: a.url ? 'Audio-Link' : a.mime && /webm|mp4|ogg/.test(a.mime) && /^Aufnahme/.test(a.name) ? 'Aufnahme' : 'Audio-Datei' }), caption),
        !isTeacher() ? null : el('div', { class: 'audio-actions' },
          el('button', { class: 'btn sm', type: 'button', text: 'Ersetzen', disabled: dis, onclick: ev => addAudio(ev.currentTarget) }),
          el('button', { class: 'btn sm danger-o', type: 'button', text: 'Entfernen', disabled: dis, onclick: () => removeAudio(card) }))),
      src ? (player = Audio_.createPlayer(src, { duration: a.duration, label: a.name })).node : null,
      el('label', { class: 'label', for: 'audio-alt', text: 'Alternativtext / Transkript' }),
      alt, el('p', { class: 'hint', id: 'alt-hint', text: 'Hilft Menschen, die nicht hören können oder das Audio nicht abspielen möchten.' }));
    area.append(card_);
  }

  function addAudio(trigger) {
    const card = Store.findCard(activeId).card;
    Audio_.openDialog({
      returnFocus: trigger,
      readingText: plain(card.html) ? card.html : '',
      onSelect: async res => {
        const old = card.audio;
        const next = { name: res.name, duration: res.duration || 0, alt: old?.alt || '' };
        if (res.blob) { next.blobId = Store.uid(); next.mime = res.mime; await Store.putBlob(next.blobId, res.blob); }
        else next.url = res.url;
        if (old?.blobId) Store.delBlob(old.blobId);
        card.audio = next; Store.save();
        await renderPanel(); render();
        toast(old ? 'Audio ersetzt.' : 'Audio hinzugefügt.');
        $('#audio-area .play-btn')?.focus();
      }
    });
  }

  function removeAudio(card) {
    const old = card.audio; card.audio = undefined; Store.save();
    renderPanel(); render();
    $('#audio-open')?.focus();
    toast('Audio entfernt.', {
      label: 'Rückgängig',
      fn: () => { card.audio = old; Store.save(); if (activeId === card.id) renderPanel(); render(); },
      expire: () => { if (!card.audio && old.blobId) Store.delBlob(old.blobId); }
    });
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && activeId && !document.querySelector('.overlay') && !openMenu) closePanel();
  });

  /* ---------- Nutzer & Einstellungen ---------- */
  function renderUser() {
    const u = me(), b = $('#user-btn');
    b.replaceChildren(avatar(u), el('span', { class: 'sr-only', text: `${u.name}, ${u.role}` }));
    b.setAttribute('aria-label', `Angemeldet als ${u.name}, ${u.role}. Ansicht wechseln`);
    $('#settings-btn').hidden = !isTeacher();
    document.querySelectorAll('#role-switch button').forEach(x => x.setAttribute('aria-pressed', String((x.dataset.role === 'Lehrkraft') === isTeacher())));
  }
  let lastStudent = 's1';
  function switchTo(id) {
    Store.setUser(id); editMode = true;
    if (!isTeacher()) lastStudent = id;
    if (activeId && !canRead()) closePanel(false);
    render(); if (activeId) renderPanel(); renderUser();
    const c = activeId && Store.findCard(activeId)?.card;
    if (c && autoRec(c)) setTimeout(() => $('#sub-open-audio')?.click(), 50);
  }
  document.querySelectorAll('#role-switch button').forEach(x => x.onclick = () => { switchTo(x.dataset.role === 'Lehrkraft' ? 't' : lastStudent); });
  $('#user-btn').onclick = e => {
    const b = e.currentTarget;
    menu(b, [{ head: 'Ansicht wechseln (Demo)' }, ...Store.USERS.map(u => ({
      label: `${u.name} · ${u.role}`, icon: avatar(u), current: u.id === me().id,
      fn: () => { switchTo(u.id); toast(`Ansicht: ${u.name} (${u.role})`); $('#user-btn').focus(); }
    }))]);
  };

  $('#settings-btn').onclick = openSettings;
  $('#share-btn').onclick = openSettings;
  function openSettings(e) {
    const trigger = e.currentTarget;
    const rows = [
      ['read', 'Leserechte für Schüler/innen', 'Schülerinnen und Schüler dürfen die Pinnwand und alle Karten ansehen.'],
      ['comments', 'Kommentare erlauben', 'Schüler/innen können Karten kommentieren.'],
      ['likes', 'Likes erlauben', 'Schüler/innen können Karten mit „Gefällt mir“ markieren.']
    ];
    const body = el('div', {}, el('p', { class: 'muted', text: 'Diese Einstellungen gelten zentral für alle Karten dieser Pinnwand.' }),
      ...rows.map(([key, title, text]) => {
        const sw = el('button', { class: 'switch', type: 'button', role: 'switch', id: 'sw-' + key, 'aria-checked': String(S.settings[key]), 'aria-labelledby': 'sl-' + key });
        sw.append(el('span', { class: 'knob' }));
        sw.onclick = () => {
          S.settings[key] = !S.settings[key]; sw.setAttribute('aria-checked', String(S.settings[key]));
          Store.save(); render(); if (activeId) renderPanel();
        };
        return el('div', { class: 'setting' }, el('div', { class: 'grow' }, el('strong', { id: 'sl-' + key, text: title }), el('span', { text })), sw);
      }),
      el('div', { class: 'setting' }, el('div', { class: 'grow' }, el('strong', { id: 'sl-w', text: 'Spaltenbreite' }), el('span', { text: 'Gilt für alle Spalten. Einzelne Spalten lassen sich über deren Drei-Punkte-Menü anpassen.' })),
        (() => { const g = el('div', { class: 'seg', role: 'radiogroup', 'aria-labelledby': 'sl-w' }, Object.keys(WIDTHS).map(k => el('button', { type: 'button', role: 'radio', 'aria-checked': String(S.settings.colWidth === k), text: WLABEL[k], onclick: () => { S.settings.colWidth = k; S.columns.forEach(c => delete c.width); Store.save(); render(); g.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.textContent === WLABEL[k]))); } }))); return g; })()),
      el('p', { class: 'notice', text: 'Tipp: Wechsle oben rechts die Ansicht auf eine Schülerin oder einen Schüler, um die Wirkung zu testen.' }));
    const m = modal({ title: 'Einstellungen der Pinnwand', body, returnFocus: trigger, footer: el('button', { class: 'btn primary', type: 'button', text: 'Fertig', onclick: () => m.close() }) });
    $('#sw-read').focus();
  }

  render();
})();
