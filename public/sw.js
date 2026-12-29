// Only here so Android can share a voice note to the app. Everything else goes to the network as usual.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'POST' || new URL(e.request.url).pathname !== '/share') return
  e.respondWith((async () => {
    const file = (await e.request.formData()).get('note')
    if (file) await (await caches.open('shared')).put('/note', new Response(file))
    return Response.redirect('/app?shared', 303)
  })())
})
