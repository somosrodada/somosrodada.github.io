// En la dirección de antes ocupa el sitio de apps/web/public/sw.js: borra lo guardado para ir sin cobertura y se quita.
// No se adelanta con skipWaiting: espera a que se cierren las pestañas, para no dejar sin mapa a quien esté en marcha.
self.addEventListener('activate', (event) => event.waitUntil(clear()));

async function clear() {
  for (const name of await caches.keys()) await caches.delete(name);
  await self.registration.unregister();
}
