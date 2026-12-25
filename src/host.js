// What is around the page: a browser, or the app. The app says so before the page starts (window.JAWZ, see ios/Jawz/Tank.swift) and
// offers four things a browser does not: a file of its own to keep her in, a knock in the hand, the share sheet, and a reminder.
export const app = window.JAWZ ?? null;
const tell = m => { window.webkit?.messageHandlers?.jawz?.postMessage(m); };
// Her books, the reef's, and the sharks before her. In a browser they are in its storage, on this device. The app keeps them in a file,
// because the storage behind a web page may be cleared after a week without a visit, and she can live longer than that without you
export const get = k => { if (app) return app.kept?.[k] ?? null; try { return localStorage.getItem(k); } catch { return null; } };
export const keep = (k, v) => { if (app) { (app.kept ??= {})[k] = v; tell({ t: 'keep', k, v }); return; } try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private window: she lives as long as the page does */ } };
export const feel = k => { if (app && k) tell({ t: 'feel', k }); };
export const picture = d => tell({ t: 'picture', d }), awake = on => tell({ t: 'awake', on });
// reminders: off until you ask for them, and iOS asks you too. The page says when, the app only passes it on
export const nudge = { get on() { return !!app?.nudge; }, barred: false, ask: on => new Promise(r => { app.nudged = v => { nudge.barred = on && !v; app.nudge = v; r(v); }; tell({ t: 'nudge', on }); }), at: list => { if (app) tell({ t: 'nudges', list }); } };
