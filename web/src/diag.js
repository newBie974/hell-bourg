// Journal de bord : note chaque etape dans le stockage du navigateur. Si l'onglet est ferme de force
// (memoire, carte graphique), la page suivante sait ou la session precedente s'est arretee et l'affiche.
const CLE = 'hb-journal', q = new URLSearchParams(location.search);
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && q.has('diag');
let lignes = [];
export const precedent = (() => { try { const j = JSON.parse(localStorage.getItem(CLE) || 'null'); return j && !j.fini ? j : null; } catch { return null; } })();
const ecrire = (fini = false) => { try { localStorage.setItem(CLE, JSON.stringify({ fini, lignes: lignes.slice(-40) })); } catch { /* stockage indisponible */ } };
export function note(texte) {
  const l = Math.round(performance.now() / 100) / 10 + ' s  ' + texte;
  lignes.push(l); ecrire();
  if (local) fetch('http://127.0.0.1:5199/log', { method: 'POST', body: l, mode: 'no-cors', keepalive: true }).catch(() => {});
}
addEventListener('error', (e) => note('ERREUR ' + (e.message || e.error) + ' @' + String(e.filename || '').split('/').pop() + ':' + e.lineno));
addEventListener('unhandledrejection', (e) => note('REJET ' + (e.reason?.message || e.reason)));
addEventListener('pagehide', () => ecrire(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) ecrire(true); else ecrire(false); });
note('page ' + (navigator.userAgent.match(/(iPhone|iPad|Android|Macintosh|Windows)[^;)]*/)?.[0] || '?') + ' | ecran ' + screen.width + 'x' + screen.height + ' x' + devicePixelRatio + ' | memoire ' + (navigator.deviceMemory || '?') + ' Go');
// banc de mesure local : la page obeit a un ordre de navigation donne par le recepteur (jamais actif en ligne)
if (local) setInterval(async () => { try { const t = await (await fetch('http://127.0.0.1:5199/cmd')).text(); if (t) location.replace(t); } catch { /* recepteur absent */ } }, 1500);
// banc de mesure : ?purge fabrique des dechets pour pousser le navigateur a faire un vrai nettoyage memoire
if (local && q.has('purge')) setTimeout(async () => { for (let r = 0; r < 14; r++) { let a = []; for (let k = 0; k < 4e6; k++) a.push({ k }); a = null; await new Promise((ok) => setTimeout(ok, 350)); } note('purge terminee'); }, 14000);
