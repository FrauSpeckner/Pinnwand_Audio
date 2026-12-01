/* Zustand: Board in localStorage, Audio-Blobs in IndexedDB */
const Store = (() => {
  const KEY = 'bycs-pinnwand-v1';
  const uid = () => Math.random().toString(36).slice(2, 10);

  const defaults = () => ({
    title: 'Unbenannt',
    columns: [
      { id: uid(), title: 'Ideen', cards: [
        { id: uid(), title: 'Willkommen auf der Pinnwand', html: '<p>Öffne diese Karte und klicke auf <b>Audio</b>.</p>' }
      ] },
      { id: uid(), title: 'In Arbeit', cards: [] }
    ]
  });

  let state;
  try { state = JSON.parse(localStorage.getItem(KEY)) || defaults(); } catch { state = defaults(); }

  const USERS = [
    { id: 't', name: 'DS', initials: 'DS', role: 'Lehrkraft', color: '#e3c767' },
    { id: 's1', name: 'Anna M.', initials: 'AM', role: 'Schüler/in', color: '#9fd3c7' },
    { id: 's2', name: 'Ben K.', initials: 'BK', role: 'Schüler/in', color: '#f2a6a0' },
    { id: 's3', name: 'Clara H.', initials: 'CH', role: 'Schüler/in', color: '#b6b9f0' }
  ];
  state.settings = Object.assign({ read: true, comments: true, likes: true, colWidth: 'm' }, state.settings);
  state.columns.forEach(c => c.cards.forEach(k => { k.author = k.author || 't'; k.likes = k.likes || []; k.comments = k.comments || []; k.recordings = k.recordings || []; k.sub = k.sub || { on: !!k.submit, types: ['audio'], vis: 'own', peer: false }; delete k.submit; }));
  let userId = localStorage.getItem('bycs-user') || 't';
  const user = () => USERS.find(u => u.id === userId) || USERS[0];
  const setUser = id => { userId = id; localStorage.setItem('bycs-user', id); };
  const userById = id => USERS.find(u => u.id === id) || { id, name: 'Unbekannt', initials: '?', role: '', color: '#ccc' };

  const listeners = [];
  let saveTimer;
  function save() {
    listeners.forEach(fn => fn('saving'));
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(state)); listeners.forEach(fn => fn('saved')); }
      catch { listeners.forEach(fn => fn('error')); }
    }, 350);
  }

  /* IndexedDB für Audio-Dateien */
  let dbp;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('bycs-pinnwand-audio', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('blobs');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  const tx = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const req = fn(d.transaction('blobs', mode).objectStore('blobs'));
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  };
  const putBlob = (id, blob) => tx('readwrite', s => s.put(blob, id)).catch(() => {});
  const getBlob = id => tx('readonly', s => s.get(id)).catch(() => null);
  const delBlob = id => tx('readwrite', s => s.delete(id)).catch(() => {});

  const findCard = id => {
    for (const col of state.columns) {
      const card = col.cards.find(c => c.id === id);
      if (card) return { col, card };
    }
    return null;
  };

  return {
    get state() { return state; },
    uid, save, USERS, user, setUser, userById, putBlob, getBlob, delBlob, findCard,
    onStatus: fn => listeners.push(fn)
  };
})();
