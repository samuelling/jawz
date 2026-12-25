// The page moved to /amity-island/, which keeps its own copy for when there is no connection. This one lets go of the old address.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.registration.unregister()));
