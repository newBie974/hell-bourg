// Clavier (codes physiques : ZQSD sur AZERTY = WASD), souris, molette
export function createInput(dom) {
  const keys = new Set();
  const s = { axis: { x: 0, y: 0 }, look: { x: 0, y: 0 }, wheel: 0, run: false, slow: false, jumpPressed: false, sitPressed: false, meowPressed: false, locked: false, onKey: null };
  const upd = () => {
    s.axis.x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    s.axis.y = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    s.run = keys.has('ShiftLeft') || keys.has('ShiftRight');
    s.slow = keys.has('AltLeft') || keys.has('ControlLeft');
    s.jumpHeld = keys.has('Space');
  };
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code); upd();
    if (e.code === 'Space') { s.jumpPressed = true; e.preventDefault(); }
    if (e.code === 'KeyC') s.sitPressed = true;
    if (e.code === 'KeyF' || e.code === 'KeyE') s.meowPressed = true;
    if (e.code.startsWith('Arrow') || e.code === 'AltLeft') e.preventDefault();
    s.onKey && s.onKey(e.code);
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); upd(); });
  addEventListener('blur', () => { keys.clear(); upd(); });
  dom.addEventListener('click', () => { if (!s.locked && !s.touch) dom.requestPointerLock?.()?.catch?.(() => {}); });
  document.addEventListener('pointerlockchange', () => { s.locked = document.pointerLockElement === dom; s.onLock && s.onLock(s.locked); });
  let drag = false;
  dom.addEventListener('mousedown', () => { drag = true; });
  addEventListener('mouseup', () => { drag = false; });
  addEventListener('mousemove', (e) => { if (s.locked || drag) { s.look.x += e.movementX; s.look.y += e.movementY; } });
  dom.addEventListener('wheel', (e) => { s.wheel += e.deltaY; e.preventDefault(); }, { passive: false });
  if (isTouch()) touchControls(dom, s, keys, upd);
  return s;
}

// Telephone / tablette : ecran tactile comme pointeur principal (ou ?touch pour forcer, ?notouch pour desactiver)
export function isTouch() {
  const q = new URLSearchParams(location.search);
  if (q.has('notouch')) return false;
  return q.has('touch') || (matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0);
}

// Commandes tactiles : manette virtuelle sous le pouce gauche (apparait ou l'on pose le doigt), camera au doigt sur le reste
// de l'ecran, pincement pour le zoom, boutons a droite. Chaque doigt est suivi par son identifiant.
function touchControls(dom, s, keys, upd) {
  s.touch = true;
  document.documentElement.classList.add('touch');
  const ui = document.createElement('div'); ui.id = 'touch'; ui.hidden = true;
  ui.innerHTML = '<div id="stick"><i></i></div>'
    + '<div id="tbtn"><button data-k="run" aria-label="Courir">Courir</button><button data-k="meow" aria-label="Miauler">Miaou</button><button data-k="sit" aria-label="S\'asseoir">Assis</button><button data-k="jump" class="big" aria-label="Sauter">Saut</button></div>'
    + '<div id="tmenu"><button data-key="Tab" aria-label="Lieux">Lieux</button><button data-key="KeyN" aria-label="Carte">Carte</button><button data-key="KeyM" aria-label="Son">Son</button></div>';
  document.body.appendChild(ui);
  s.showTouch = (v) => { ui.hidden = !v; };
  const stick = ui.querySelector('#stick'), knob = stick.firstElementChild, R = 56;
  let moveId = null, ox = 0, oy = 0, lookId = null, lx = 0, ly = 0, runOn = false, pinch = 0;
  const setAxis = (x, y) => { s.axis.x = x; s.axis.y = y; const m = Math.hypot(x, y); s.slow = m > 0.05 && m < 0.5; s.run = runOn && m > 0.5; };
  const others = () => { upd(); s.run = runOn; };                       // un clavier branche reste utilisable
  dom.addEventListener('touchstart', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (moveId === null && t.clientX < innerWidth * 0.42) {
        moveId = t.identifier; ox = t.clientX; oy = t.clientY;
        stick.style.left = ox + 'px'; stick.style.top = oy + 'px'; stick.classList.add('on'); knob.style.transform = '';
      } else if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
    }
    if (e.touches.length === 2 && moveId === null) pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  }, { passive: false });
  dom.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (e.touches.length === 2 && moveId === null && pinch) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      s.wheel += (pinch - d) * 3; pinch = d; return;
    }
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) {
        let dx = t.clientX - ox, dy = t.clientY - oy; const l = Math.hypot(dx, dy);
        if (l > R) { dx *= R / l; dy *= R / l; }
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        const dead = 0.12, m = Math.min(l / R, 1), k = m < dead ? 0 : (m - dead) / (1 - dead) / (m || 1);
        setAxis(dx / R * k, -dy / R * k);
      } else if (t.identifier === lookId) { s.look.x += (t.clientX - lx) * 2.2; s.look.y += (t.clientY - ly) * 2.2; lx = t.clientX; ly = t.clientY; }
    }
  }, { passive: false });
  const end = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) { moveId = null; stick.classList.remove('on'); setAxis(0, 0); others(); }
      if (t.identifier === lookId) lookId = null;
    }
    if (e.touches.length < 2) pinch = 0;
  };
  dom.addEventListener('touchend', end); dom.addEventListener('touchcancel', end);
  for (const b of ui.querySelectorAll('button')) {
    const k = b.dataset.k, key = b.dataset.key;
    b.addEventListener('touchstart', (e) => {
      e.preventDefault(); e.stopPropagation(); b.classList.add('down');
      if (k === 'jump') { s.jumpPressed = true; s.jumpHeld = true; }
      else if (k === 'sit') s.sitPressed = true;
      else if (k === 'meow') s.meowPressed = true;
      else if (k === 'run') { runOn = !runOn; b.classList.toggle('lit', runOn); s.run = runOn && Math.hypot(s.axis.x, s.axis.y) > 0.5; }
      else if (key) s.onKey && s.onKey(key);
    }, { passive: false });
    const up = (e) => { e.preventDefault(); b.classList.remove('down'); if (k === 'jump') s.jumpHeld = false; };
    b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
  }
  addEventListener('contextmenu', (e) => e.preventDefault());
}
