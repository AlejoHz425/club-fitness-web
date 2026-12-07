/* Club Fitness · service worker.

   «Primero lo que ya tengo»: pinta al instante con la copia guardada y, por
   detrás, se baja la versión nueva y la deja lista para la próxima vez.

   Antes era al revés —siempre a la red primero—, y eso costaba bajar el
   archivo entero, casi 400 KB, cada vez que se abría la app. En wifi no se
   nota; con datos móviles son varios segundos de pantalla en blanco.

   No se queda pegada una versión vieja. La app pregunta sola si hay una más
   nueva, y esa pregunta lleva «?revisar=» en la dirección: cuando una
   dirección pide algo fresco (revisar, v, cb) esto va a la red sí o sí y no
   contesta con la copia. Así el aviso de «Versión nueva» sigue funcionando.

   Solo guarda archivos de este mismo sitio. */
const CACHE = 'clubfitness-v202612062045';

/* las páginas se guardan bajo su dirección limpia, sin la cola de la
   dirección: si no, cada «?v=…» dejaría una copia distinta y acabaríamos
   con media docena del mismo archivo */
const limpia = (url) => new Request(url.origin + url.pathname, {credentials:'same-origin'});

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('clubfitness-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // fuentes de Google: directo a la red

  const navega  = req.mode === 'navigate';
  const fresco  = url.searchParams.has('revisar') || url.searchParams.has('v') ||
                  url.searchParams.has('cb');
  /* la copia se guarda siempre bajo la dirección limpia: tanto la página
     como lo que se pide con «?revisar=» o «?v=» son el MISMO archivo, y
     dejar una copia por cada cola llenaría el teléfono de duplicados */
  const clave   = (navega || fresco) ? limpia(url) : req;

  const guardar = (res) => {
    if (res && res.ok && res.type === 'basic') {
      const copia = res.clone();
      caches.open(CACHE).then((c) => c.put(clave, copia)).catch(() => {});
    }
    return res;
  };

  e.respondWith((async () => {
    // alguien pide expresamente lo último: a la red, y la copia solo si no hay
    if (fresco) {
      const res = await fetch(req, { cache: 'no-store' }).then(guardar).catch(() => null);
      return res || (await caches.match(clave)) || Response.error();
    }

    const tengo = await caches.match(clave);
    const red   = fetch(req, { cache: 'no-cache' }).then(guardar).catch(() => null);

    if (tengo) return tengo;                 // instantáneo; la red actualiza por detrás
    const res = await red;
    if (res) return res;
    const portada = navega ? await caches.match(limpia(new URL('./', self.location))) : null;
    return portada || Response.error();
  })());
});
