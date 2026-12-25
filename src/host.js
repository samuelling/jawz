// What is around the page: a browser, or the app. The app says so before the page starts (window.JAWZ, see ios/Jawz/Tank.swift) and
// offers four things a browser does not: a file of its own to keep her in, a knock in the hand, the share sheet, and a reminder.
export const app = window.JAWZ ?? null;
const tell = m => { window.webkit?.messageHandlers?.jawz?.postMessage(m); };
// Her books, the reef's, and the sharks before her. In a browser they are in its storage, on this device. The app keeps them in a file,
// because the storage behind a web page may be cleared after a week without a visit, and she can live longer than that without you
export const get = k => { if (app) return app.kept?.[k] ?? null; try { return localStorage.getItem(k); } catch { return null; } };
export const keep = (k, v) => { if (app) { (app.kept ??= {})[k] = v; tell({ t: 'keep', k, v }); return; } try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private window: she lives as long as the page does */ } };
export const feel = k => { if (app && k) tell({ t: 'feel', k }); };
export const awake = on => tell({ t: 'awake', on });
// something to take away, a picture or a table: the app's share sheet, a phone's own, or a download
export const give = async (b, name) => {
  if (app) { const r = new FileReader(); r.onload = () => tell({ t: 'file', name, d: r.result.slice(r.result.indexOf(',') + 1) }); r.readAsDataURL(b); return; }
  const f = new File([b], name, { type: b.type }); if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
// start over, once the graphics have been taken away: the app opens a new page, with her books as they are now, and a browser loads this one again. plain: with less in the water
export const again = plain => { if (app) { tell({ t: 'again' }); return; } const u = new URL(location.href); if (plain) { u.searchParams.set('low', ''); u.searchParams.set('plain', ''); } history.replaceState(null, '', u); location.reload(); };
// reminders: off until you ask for them, and iOS asks you too. The page says when, the app only passes it on
export const nudge = { get on() { return !!app?.nudge; }, barred: false, ask: on => new Promise(r => { app.nudged = v => { nudge.barred = on && !v; app.nudge = v; r(v); }; tell({ t: 'nudge', on }); }), at: list => { if (app) tell({ t: 'nudges', list }); } };
