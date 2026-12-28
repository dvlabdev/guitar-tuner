// Tiene aggiornata l'app installata. Android la riprende dalla memoria senza
// ricaricarla, quindi si cerca una versione nuova anche a ogni ritorno.

/** @param {() => boolean} isIdle true se ricaricare ora non interrompe nulla */
export async function keepUpdated(isIdle) {
  const { serviceWorker } = navigator;
  let installed = Boolean(serviceWorker.controller); // falso solo alla prima visita
  let stale = false; // la versione nuova è attiva, la pagina è ancora la vecchia

  serviceWorker.addEventListener('controllerchange', () => {
    if (!installed) {
      installed = true;
      return;
    }
    stale = true;
    if (document.hidden || isIdle()) location.reload();
  });
  const registration = await serviceWorker.register('sw.js');
  document.addEventListener('visibilitychange', () => {
    if (stale) location.reload();
    else if (!document.hidden) registration.update().catch(() => {}); // senza rete si riprova dopo
  });

  // A questo punto i file della pagina sono caricati: la versione nuova può
  // subentrare senza mescolarsi.
  const promote = (worker) => {
    if (!worker) return;
    const activate = () => worker.state === 'installed' && worker.postMessage('activate');
    worker.addEventListener('statechange', activate);
    activate();
  };
  promote(registration.waiting);
  promote(registration.installing);
  registration.addEventListener('updatefound', () => promote(registration.installing));
}
