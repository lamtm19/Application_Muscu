/* ================================================================
   ecran.js — Garder l'écran allumé (Wake Lock)
   ----------------------------------------------------------------
   Tant que l'app est ouverte (et que le réglage « Garder l'écran
   allumé » est actif), le téléphone ne se met pas en veille.
   iOS relâche le verrou dès que l'app passe en arrière-plan, et parfois
   sans prévenir : on le redemande au retour dans l'app, à chaque toucher
   et dès qu'il est relâché.
================================================================ */
import { donnees } from './store.js';

let verrou = null;
let enCours = false;

export async function garderAllume() {
  if (!donnees.reglages.ecran) { liberer(); return; }
  if (verrou || enCours) return;
  if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  enCours = true;
  try {
    verrou = await navigator.wakeLock.request('screen');
    verrou.addEventListener('release', () => {
      verrou = null;
      // Relâché par le système alors que l'app est toujours à l'écran : on le reprend
      if (document.visibilityState === 'visible') setTimeout(garderAllume, 1000);
    });
  } catch { /* refusé (mode économie d'énergie…) : on réessaiera au prochain toucher */ }
  enCours = false;
}

export function liberer() {
  if (verrou) { const v = verrou; verrou = null; v.release().catch(() => {}); }
}

export function brancherEcran() {
  garderAllume();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') garderAllume(); });
  window.addEventListener('pageshow', garderAllume);
  // Certains iPhone n'accordent le verrou qu'après un toucher
  ['touchend', 'click'].forEach(t => document.addEventListener(t, () => { if (!verrou) garderAllume(); }, { capture: true, passive: true }));
}
