/**
 * Service worker mínimo para desarrollo.
 *
 * El worker de producción (`sw.js`) cachea chunks y shells; en desarrollo eso
 * rompe el refresco en caliente. Este worker solo existe para que Web Push se
 * pueda probar en localhost sin activar la caché offline.
 */
importScripts("/push-handler.js");
