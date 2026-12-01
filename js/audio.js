/* Audio: Dialog (Aufnehmen / Hochladen / Link), Player, Hilfsfunktionen */
const Audio_ = (() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(c => c != null && n.append(c));
    return n;
  };

  const fmt = s => {
    if (!isFinite(s) || s < 0) s = 0;
    s = Math.round(s);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };
  const fmtLong = s => { s = Math.round(s || 0); return s < 60 ? `${s} Sekunden` : `${Math.floor(s / 60)} Min. ${s % 60} Sek.`; };

  const ALLOWED_EXT = ['mp3', 'm4a', 'wav', 'ogg'];
  const MAX_MB = 25;
  const MAX_REC = 300; // Sekunden

  function getDuration(src) {
    return new Promise(resolve => {
      const a = new Audio();
      a.preload = 'metadata';
      let done = false;
      const finish = v => { if (!done) { done = true; resolve(v); } };
      a.onloadedmetadata = () => {
        if (a.duration === Infinity) {
          a.currentTime = 1e101;
          a.ontimeupdate = () => { a.ontimeupdate = null; finish(a.duration); };
        } else finish(a.duration);
      };
      a.onerror = () => finish(null);
      setTimeout(() => finish(null), 6000);
      a.src = src;
    });
  }

  /* ---------- Player ---------- */
  function createPlayer(src, { duration, label } = {}) {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.src = src;
    const speeds = [1, 1.25, 1.5, 0.75];
    let si = 0;
    let known = duration || 0;

    const playBtn = el('button', { class: 'play-btn', type: 'button', 'aria-label': 'Abspielen' });
    const setIcon = playing => {
      playBtn.innerHTML = playing
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
      playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Abspielen');
    };
    setIcon(false);

    const seek = el('input', { type: 'range', min: 0, max: 1000, value: 0, step: 1, 'aria-label': 'Position im Audio' });
    const time = el('span', { class: 'player-time', 'aria-hidden': 'true', text: `0:00 / ${fmt(known)}` });
    const speedBtn = el('button', { class: 'speed-btn', type: 'button', 'aria-label': 'Wiedergabegeschwindigkeit: 1-fach', text: '1×' });
    const err = el('p', { class: 'field-error', role: 'alert', hidden: true });

    const dur = () => (isFinite(audio.duration) && audio.duration > 0 ? audio.duration : known);
    const paint = () => {
      const d = dur();
      seek.value = d ? Math.min(1000, (audio.currentTime / d) * 1000) : 0;
      seek.style.setProperty('--p', seek.value / 10 + '%');
      seek.setAttribute('aria-valuetext', `${fmt(audio.currentTime)} von ${fmt(d)}`);
      time.textContent = `${fmt(audio.currentTime)} / ${fmt(d)}`;
    };
    paint();

    playBtn.onclick = () => {
      if (audio.paused) audio.play().catch(() => { err.hidden = false; err.textContent = 'Dieses Audio kann nicht abgespielt werden.'; });
      else audio.pause();
    };
    audio.onplay = () => setIcon(true);
    audio.onpause = () => setIcon(false);
    audio.onended = () => { setIcon(false); audio.currentTime = 0; paint(); };
    audio.ontimeupdate = paint;
    audio.onloadedmetadata = () => { if (isFinite(audio.duration)) known = audio.duration; paint(); };
    audio.onerror = () => { err.hidden = false; err.textContent = 'Audio konnte nicht geladen werden. Prüfe den Link oder lade die Datei neu hoch.'; };
    seek.oninput = () => { const d = dur(); if (d) { audio.currentTime = (seek.value / 1000) * d; paint(); } };
    speedBtn.onclick = () => {
      si = (si + 1) % speeds.length;
      audio.playbackRate = speeds[si];
      speedBtn.textContent = speeds[si] + '×';
      speedBtn.setAttribute('aria-label', `Wiedergabegeschwindigkeit: ${String(speeds[si]).replace('.', ',')}-fach`);
    };

    const node = el('div', { class: 'player', role: 'group', 'aria-label': label ? `Audio-Player: ${label}` : 'Audio-Player' },
      el('div', { class: 'player-row' }, playBtn, seek, time, speedBtn), err);
    return { node, audio, destroy() { audio.pause(); audio.removeAttribute('src'); audio.load(); } };
  }

  /* ---------- Dialog ---------- */
  function openDialog({ onSelect, returnFocus, readingText = '', recordOnly = false, submit = false }) {
    let stream, recorder, chunks = [], audioCtx, raf, timerId;
    let elapsed = 0, startedAt = 0, previewUrl = null, recMime = '';
    let current = null; // aktuelle Ansicht für Aufräumen

    const overlay = el('div', { class: 'overlay' });
    const dlg = el('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dlg-title' });
    overlay.append(dlg);
    document.body.append(overlay);
    document.body.classList.add('modal-open');

    function cleanupRecording() {
      cancelAnimationFrame(raf);
      clearInterval(timerId);
      if (recorder && recorder.state !== 'inactive') { recorder.ondataavailable = null; recorder.onstop = null; try { recorder.stop(); } catch {} }
      if (stream) stream.getTracks().forEach(t => t.stop());
      if (audioCtx) audioCtx.close().catch(() => {});
      stream = recorder = audioCtx = null;
      if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
    }

    function close() {
      cleanupRecording();
      document.removeEventListener('keydown', onKey, true);
      overlay.remove();
      document.body.classList.remove('modal-open');
      if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    }
    function choose(result) { onSelect(result); close(); }

    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); if (current === 'choose' || recordOnly) close(); else view('choose'); return; }
      if (e.key !== 'Tab') return;
      const f = [...dlg.querySelectorAll('button, input, a[href], [tabindex]:not([tabindex="-1"])')].filter(n => !n.disabled && n.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKey, true);
    overlay.addEventListener('mousedown', e => { if (e.target === overlay) close(); });

    function shell(title, subtitle, body, { back = true } = {}) {
      dlg.replaceChildren(
        el('div', { class: 'dialog-head' },
          back ? el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Zurück zur Auswahl', onclick: () => view('choose'), html: '' }) : null,
          el('div', {}, el('h2', { id: 'dlg-title', text: title }), subtitle ? el('p', { class: 'muted', text: subtitle }) : null),
          el('button', { class: 'icon-btn close', type: 'button', 'aria-label': 'Dialog schließen', onclick: close })),
        el('div', { class: 'dialog-body' },
          readingText ? el('div', { class: 'reading-box' }, el('div', { class: 'tiny', id: 'rt-label', text: 'Auftrag' }),
            el('div', { class: 'reading', tabindex: '0', role: 'region', 'aria-labelledby': 'rt-label', html: readingText })) : null,
          body));
      if (readingText) dlg.classList.add('with-text');
      dlg.classList.toggle('kids', recordOnly);
      const b = dlg.querySelector('.icon-btn:not(.close)');
      if (b) b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      dlg.querySelector('.close').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
    }

    function view(name) {
      cleanupRecording();
      current = name;
      ({ choose: viewChoose, record: viewRecord, upload: viewUpload, link: viewLink })[name]();
    }

    const ICONS = {
      mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3 3 0 003-3V6a3 3 0 10-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.92V22h2v-3.08A7 7 0 0019 12z"/></svg>',
      upload: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l5 5h-3.5v6h-3V8H7l5-5zM5 18h14v3H5z"/></svg>',
      link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.6 13.4a1 1 0 010-1.4l3-3a3 3 0 114.2 4.2l-1.5 1.5-1.4-1.4 1.5-1.5a1 1 0 00-1.4-1.4l-3 3a1 1 0 01-1.4 0zm2.8-2.8a1 1 0 010 1.4l-3 3a3 3 0 11-4.2-4.2l1.5-1.5 1.4 1.4-1.5 1.5a1 1 0 001.4 1.4l3-3a1 1 0 011.4 0z"/></svg>'
    };

    /* --- Auswahl --- */
    function viewChoose() {
      const opt = (icon, title, text, target) => el('button', { class: 'option', type: 'button', onclick: () => view(target) },
        el('span', { class: 'option-icon', html: icon }),
        el('span', { class: 'option-text' }, el('strong', { text: title }), el('span', { text })),
        el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
      shell('Audio hinzufügen', 'Wie möchtest du Audio zu dieser Karte hinzufügen?', el('div', { class: 'options', role: 'group', 'aria-label': 'Audio-Quelle wählen' },
        opt(ICONS.mic, 'Aufnehmen', 'Direkt mit dem Mikrofon sprechen', 'record'),
        opt(ICONS.upload, 'Datei hochladen', 'MP3, M4A, WAV oder OGG', 'upload'),
        opt(ICONS.link, 'Link einfügen', 'Adresse einer Audio-Datei im Web', 'link')), { back: false });
      dlg.querySelector('.option').focus();
    }

    /* --- Aufnehmen --- */
    function viewRecord() {
      const supported = navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder;
      const body = el('div', { class: 'rec' });
      shell(recordOnly ? (submit ? 'Deine Abgabe' : 'Einsprechen') : 'Audio aufnehmen', recordOnly ? 'Lies den Auftrag und drücke den roten Knopf.' : readingText ? 'Löse den Auftrag und sprich in dein Mikrofon.' : 'Sprich direkt in dein Mikrofon.', body, { back: !recordOnly });

      if (!supported) {
        body.append(errorBox('Aufnahme wird nicht unterstützt', 'Dein Browser oder diese Verbindung erlaubt keine Mikrofonaufnahme (HTTPS nötig). Du kannst stattdessen eine Datei hochladen.', 'upload', 'Datei hochladen'));
        return;
      }

      const timer = el('div', { class: 'rec-timer', role: 'timer', 'aria-label': 'Aufnahmedauer', text: '0:00' });
      const status = el('p', { class: 'rec-status', 'aria-live': 'polite', text: 'Bereit zur Aufnahme' });
      const meter = el('div', { class: 'meter', role: 'img', 'aria-label': 'Eingangspegel' }, el('div', { class: 'meter-bar' }));
      const bar = $('.meter-bar', meter);
      const controls = el('div', { class: 'rec-controls' });
      body.append(timer, meter, status, controls);

      const btn = (cls, text, fn, icon) => el('button', { class: 'btn ' + cls, type: 'button', onclick: fn, html: (icon || '') + `<span>${text}</span>` });

      const idle = () => {
        elapsed = 0; chunks = []; timer.textContent = '0:00'; bar.style.width = '0%';
        timer.classList.remove('live');
        status.textContent = recordOnly ? 'Bereit? Dann drück auf den Knopf!' : 'Bereit zur Aufnahme';
        const start = btn('primary big rec-start', recordOnly ? 'Los geht’s!' : 'Aufnahme starten', startRec, '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/></svg>');
        controls.replaceChildren(start); start.focus();
      };

      async function startRec() {
        status.textContent = 'Warte auf Mikrofon-Freigabe …';
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (e) {
          const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
          const none = e && e.name === 'NotFoundError';
          body.replaceChildren(errorBox(
            denied ? 'Zugriff auf das Mikrofon verweigert' : none ? 'Kein Mikrofon gefunden' : 'Mikrofon nicht verfügbar',
            denied ? 'Erlaube den Mikrofonzugriff in der Adressleiste deines Browsers (Schloss-Symbol) und versuche es erneut. Alternativ kannst du eine Datei hochladen.'
              : none ? 'Schließe ein Mikrofon an und versuche es erneut.' : 'Das Mikrofon wird eventuell von einer anderen App verwendet.',
            'retry', 'Erneut versuchen'));
          return;
        }
        const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
        recMime = types.find(t => MediaRecorder.isTypeSupported(t)) || '';
        recorder = new MediaRecorder(stream, recMime ? { mimeType: recMime } : undefined);
        recMime = recorder.mimeType || recMime || 'audio/webm';
        recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
        recorder.onstop = finish;
        recorder.start(250);

        try {
          audioCtx = new (window.AudioContext || window.webkitAudioContext)();
          const an = audioCtx.createAnalyser(); an.fftSize = 512;
          audioCtx.createMediaStreamSource(stream).connect(an);
          const data = new Uint8Array(an.fftSize);
          const loop = () => {
            an.getByteTimeDomainData(data);
            let peak = 0; for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
            bar.style.width = Math.min(100, (peak / 128) * 140) + '%';
            raf = requestAnimationFrame(loop);
          };
          loop();
        } catch {}

        startedAt = Date.now(); elapsed = 0;
        timerId = setInterval(tick, 200);
        recording();
      }

      function tick() {
        if (recorder && recorder.state === 'recording') {
          elapsed += 0.2;
          timer.textContent = fmt(elapsed);
          if (elapsed >= MAX_REC) stopRec();
        }
      }

      function recording() {
        timer.classList.add('live');
        status.textContent = 'Aufnahme läuft …';
        const pause = btn('', 'Pause', () => {
          if (recorder.state === 'recording') {
            recorder.pause(); status.textContent = 'Pausiert'; timer.classList.remove('live');
            pause.querySelector('span').textContent = 'Fortsetzen';
          } else {
            recorder.resume(); status.textContent = 'Aufnahme läuft …'; timer.classList.add('live');
            pause.querySelector('span').textContent = 'Pause';
          }
        }, '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>');
        const stop = btn('danger big', recordOnly ? 'Fertig' : 'Stopp', stopRec, '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>');
        controls.replaceChildren(pause, stop); stop.focus();
      }

      function stopRec() {
        clearInterval(timerId); cancelAnimationFrame(raf);
        if (recorder && recorder.state !== 'inactive') recorder.stop();
      }

      function finish() {
        if (stream) stream.getTracks().forEach(t => t.stop());
        if (audioCtx) audioCtx.close().catch(() => {});
        const blob = new Blob(chunks, { type: recMime });
        if (!blob.size) { body.replaceChildren(errorBox('Keine Aufnahme erhalten', 'Es wurden keine Audiodaten aufgezeichnet.', 'retry', 'Erneut versuchen')); return; }
        previewUrl = URL.createObjectURL(blob);
        const ext = /mp4/.test(recMime) ? 'm4a' : /ogg/.test(recMime) ? 'ogg' : 'webm';
        const player = createPlayer(previewUrl, { duration: elapsed, label: 'Vorschau' });
        const stamp = new Date().toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
        timer.textContent = fmt(elapsed);
        status.textContent = recordOnly ? 'Super! Hör dir deine Aufnahme an.' : 'Aufnahme beendet – höre sie dir an.';
        bar.style.width = '0%';
        controls.replaceChildren(
          player.node,
          el('div', { class: 'btn-row' },
            btn('', recordOnly ? 'Nochmal' : 'Neu aufnehmen', () => { player.destroy(); cleanupRecording(); idle(); }, '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a7 7 0 107 7h-2a5 5 0 11-5-5V5l4 3.5L12 12V9a3 3 0 100 6" fill="none"/><path d="M17.65 6.35A8 8 0 104 12h2a6 6 0 116-6v3l4-4-4-4v3a8 8 0 015.65 2.35z"/></svg>'),
            btn('primary big', submit ? 'Abgeben' : recordOnly ? 'Speichern' : 'Übernehmen', () => { player.destroy(); choose({ blob, name: `Aufnahme ${stamp}`, duration: elapsed, mime: recMime, fileName: `aufnahme.${ext}` }); }, '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>')));
        $('.play-btn', controls).focus();
      }

      body.addEventListener('click', e => {
        const t = e.target.closest('[data-action]');
        if (!t) return;
        if (t.dataset.action === 'retry') { view('record'); }
        if (t.dataset.action === 'upload') view('upload');
      });

      idle();
    }

    function errorBox(title, text, action, actionLabel) {
      const box = el('div', { class: 'error-box', role: 'alert' },
        el('span', { class: 'err-icon', html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2L1 21h22L12 2zm1 15h-2v-2h2v2zm0-4h-2V9h2v4z"/></svg>' }), el('h3', { text: title }), el('p', { text }),
        el('div', { class: 'btn-row' },
          el('button', { class: 'btn primary', type: 'button', 'data-action': action, text: actionLabel }),
          action === 'retry' ? el('button', { class: 'btn', type: 'button', 'data-action': 'upload', text: 'Datei hochladen' }) : null));
      setTimeout(() => $('.btn.primary', box)?.focus(), 0);
      return box;
    }

    /* --- Hochladen --- */
    function viewUpload() {
      const msg = el('p', { class: 'field-error', role: 'alert', hidden: true });
      const input = el('input', { type: 'file', class: 'sr-only', accept: '.mp3,.m4a,.wav,.ogg,audio/*', id: 'audio-file', tabindex: '-1' });
      const zone = el('button', { class: 'dropzone', type: 'button', onclick: () => input.click() },
        el('span', { class: 'option-icon big', html: ICONS.upload }),
        el('strong', { text: 'Datei hierher ziehen' }),
        el('span', { text: 'oder klicken, um eine Datei auszuwählen' }),
        el('small', { text: `MP3, M4A, WAV oder OGG · max. ${MAX_MB} MB` }));
      shell('Audio-Datei hochladen', null, el('div', {}, zone, input, msg));

      const fail = t => { msg.hidden = false; msg.textContent = t; zone.classList.add('invalid'); zone.focus(); };
      async function handle(file) {
        if (!file) return;
        msg.hidden = true; zone.classList.remove('invalid');
        const ext = (file.name.split('.').pop() || '').toLowerCase();
        if (!ALLOWED_EXT.includes(ext) && !/^audio\/(mpeg|mp4|x-m4a|wav|x-wav|ogg)/.test(file.type)) {
          return fail(`„${file.name}“ hat ein nicht unterstütztes Format. Erlaubt sind MP3, M4A, WAV und OGG.`);
        }
        if (file.size > MAX_MB * 1048576) return fail(`Die Datei ist zu groß (${(file.size / 1048576).toFixed(1).replace('.', ',')} MB). Maximal ${MAX_MB} MB erlaubt.`);
        zone.classList.add('busy'); zone.querySelector('strong').textContent = 'Datei wird geprüft …';
        const url = URL.createObjectURL(file);
        const d = await getDuration(url);
        URL.revokeObjectURL(url);
        if (d == null) { zone.classList.remove('busy'); zone.querySelector('strong').textContent = 'Datei hierher ziehen'; return fail('Die Datei konnte nicht gelesen werden. Sie ist eventuell beschädigt.'); }
        choose({ blob: file, name: file.name.replace(/\.[^.]+$/, ''), duration: d, mime: file.type || 'audio/' + ext, fileName: file.name });
      }
      input.onchange = () => handle(input.files[0]);
      ['dragenter', 'dragover'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.add('drag'); }));
      ['dragleave', 'drop'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.remove('drag'); }));
      zone.addEventListener('drop', e => handle(e.dataTransfer.files[0]));
      zone.focus();
    }

    /* --- Link --- */
    function viewLink() {
      const input = el('input', { type: 'url', id: 'audio-url', class: 'input', placeholder: 'https://beispiel.de/audio.mp3', autocomplete: 'off', 'aria-describedby': 'url-hint url-err' });
      const err = el('p', { class: 'field-error', id: 'url-err', role: 'alert', hidden: true });
      const ok = el('button', { class: 'btn primary', type: 'submit', text: 'Audio hinzufügen' });
      const form = el('form', { novalidate: true },
        el('label', { for: 'audio-url', class: 'label', text: 'Link zur Audio-Datei' }), input,
        el('p', { class: 'hint', id: 'url-hint', text: 'Der Link muss direkt auf eine Audio-Datei zeigen (z. B. .mp3).' }), err,
        el('div', { class: 'btn-row' }, ok));
      shell('Audio-Link einfügen', null, form);
      input.focus();
      form.onsubmit = async e => {
        e.preventDefault();
        err.hidden = true; input.removeAttribute('aria-invalid');
        const v = input.value.trim();
        let u; try { u = new URL(v); if (!/^https?:$/.test(u.protocol)) throw 0; } catch {
          err.hidden = false; err.textContent = 'Bitte gib einen gültigen Link ein, der mit https:// beginnt.'; input.setAttribute('aria-invalid', 'true'); input.focus(); return;
        }
        ok.disabled = true; ok.textContent = 'Link wird geprüft …';
        const d = await getDuration(v);
        ok.disabled = false; ok.textContent = 'Audio hinzufügen';
        if (d == null) {
          err.hidden = false; err.textContent = 'Unter diesem Link wurde kein abspielbares Audio gefunden. Prüfe die Adresse.'; input.setAttribute('aria-invalid', 'true'); input.focus(); return;
        }
        const name = decodeURIComponent(u.pathname.split('/').pop() || u.hostname).replace(/\.[^.]+$/, '') || u.hostname;
        choose({ url: v, name, duration: d });
      };
    }

    view(recordOnly ? 'record' : 'choose');
  }

  return { openDialog, createPlayer, fmt, fmtLong, el };
})();
