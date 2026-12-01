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
    const node = el('div', { class: 'menu', role: 'menu' }, items.map(it => el('button', { type: 'button', role: 'menuitem', class: it.danger ? 'danger' : '', text: it.label, onclick: () => { closeMenu(false); it.fn(); } })));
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
    boardEl.replaceChildren(...S.columns.map(columnEl));
    boardEl.append(el('div', { class: 'col-add' }, el('button', { class: 'btn gold', type: 'button', id: 'add-col', html: ICON.plus + '<span>Neue Spalte</span>', onclick: addColumn })));
    if (focusAfter) { const t = document.querySelector(focusAfter); if (t) t.focus(); focusAfter = null; }
  }

  function badge(card) {
    if (!card.audio) return null;
    return el('span', { class: 'badge', title: 'Enthält Audio', 'aria-label': `Enthält Audio, Dauer ${fmtLong(card.audio.duration)}` },
      el('span', { html: ICON.audio }), el('span', { 'aria-hidden': 'true', text: fmt(card.audio.duration) }));
  }

  function cardEl(col, card) {
    const open = el('button', { class: 'card-open', type: 'button', 'data-card': card.id, onclick: () => openPanel(card.id) },
      el('span', { class: 'card-title', text: card.title || 'Ohne Titel' }), badge(card));
    const more = el('button', { class: 'icon-btn sm', type: 'button', 'aria-label': `Menü für Karte ${card.title || 'Ohne Titel'}`, 'aria-haspopup': 'menu', 'aria-expanded': 'false', html: ICON.dots });
    more.onclick = () => menu(more, [
      { label: 'Öffnen', fn: () => openPanel(card.id) },
      { label: 'Löschen', danger: true, fn: () => deleteCard(card.id) }
    ]);
    return el('li', { class: 'card' + (card.id === activeId ? ' active' : ''), 'aria-current': card.id === activeId ? 'true' : null }, open, more);
  }

  function columnEl(col) {
    const h = el('h2', { class: 'col-title', tabindex: 0, role: 'button', 'aria-label': `Spalte ${col.title} umbenennen`, text: col.title });
    const doRename = () => rename(h, col.title, 'col-title-input', v => { col.title = v; Store.save(); focusAfter = `[data-col="${col.id}"] .col-title`; render(); });
    h.onclick = doRename;
    h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doRename(); } };
    const more = el('button', { class: 'icon-btn sm', type: 'button', 'aria-label': `Menü für Spalte ${col.title}`, 'aria-haspopup': 'menu', 'aria-expanded': 'false', html: ICON.dots });
    more.onclick = () => menu(more, [
      { label: 'Umbenennen', fn: doRename },
      { label: 'Spalte löschen', danger: true, fn: () => deleteColumn(col) }
    ]);
    const list = el('ul', { class: 'cards', 'aria-label': `Karten in ${col.title}` }, col.cards.map(c => cardEl(col, c)));
    return el('section', { class: 'column', 'data-col': col.id, 'aria-label': `Spalte ${col.title}` },
      el('div', { class: 'col-head' }, h, more), list,
      el('button', { class: 'add-card', type: 'button', html: ICON.plus + '<span>Neue Karte</span>', onclick: () => addCard(col) }));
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
    const card = { id: Store.uid(), title: '', html: '' };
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

  function teardownPlayer() {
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
  }

  function closePanel(returnFocus = true) {
    teardownPlayer();
    const id = activeId; activeId = null;
    panelEl.hidden = true; panelEl.replaceChildren();
    document.body.classList.remove('panel-open');
    render();
    if (returnFocus && id) document.querySelector(`[data-card="${id}"]`)?.focus();
  }

  function mediaBtn(icon, label, fn, cls = '') {
    return el('button', { class: 'media-btn ' + cls, type: 'button', 'aria-label': label, onclick: fn, disabled: !editMode },
      el('span', { html: icon }), el('span', { class: 'media-label', text: label }));
  }

  async function renderPanel() {
    teardownPlayer();
    const f = Store.findCard(activeId); if (!f) return;
    const { col, card } = f;
    const dis = !editMode;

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

    const editor = el('div', { class: 'editor' },
      el('div', { class: 'toolbar', role: 'toolbar', 'aria-label': 'Textformatierung' },
        [['bold', '<b>B</b>', 'Fett'], ['italic', '<i>I</i>', 'Kursiv'], ['underline', '<u>U</u>', 'Unterstrichen'], ['insertUnorderedList', '• Liste', 'Aufzählung'], ['insertOrderedList', '1. Liste', 'Nummerierte Liste']]
          .map(([cmd, h, l]) => el('button', { type: 'button', class: 'tb', 'aria-label': l, title: l, html: h, disabled: dis, onmousedown: e => e.preventDefault(), onclick: () => { document.execCommand(cmd); ed.focus(); } }))),
      (window.ed = el('div', { id: 'card-body', class: 'editor-body', contenteditable: String(!dis), role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Beschreibung', html: card.html })));
    const ed = window.ed;
    ed.oninput = () => { card.html = ed.innerHTML; Store.save(); };

    panelEl.replaceChildren(
      el('div', { class: 'panel-top' },
        el('button', { id: 'panel-close', class: 'icon-btn', type: 'button', 'aria-label': 'Karte schließen', html: ICON.close, onclick: () => closePanel() }),
        el('div', { class: 'panel-col', text: col.title }),
        el('span', { class: 'spacer' }),
        el('span', { class: 'switch-label', text: 'Bearbeitungsmodus' }), toggle,
        el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Karte löschen', html: ICON.trash, onclick: () => deleteCard(card.id) })),
      el('div', { class: 'panel-body' },
        el('label', { for: 'card-title', class: 'label', text: 'Titel' }), title,
        el('div', { class: 'label', id: 'media-label', text: 'Medien' }), media, audioArea,
        el('label', { for: 'card-body', class: 'label', text: 'Beschreibung' }), editor),
      el('div', { class: 'panel-foot' }, el('button', { class: 'btn', type: 'button', text: 'Schließen', onclick: () => closePanel() })));
    panelEl.setAttribute('role', 'complementary');
    panelEl.setAttribute('aria-label', 'Karte bearbeiten');

    await renderAudio(card, audioArea, dis);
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
        el('div', { class: 'audio-actions' },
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

  render();
})();
