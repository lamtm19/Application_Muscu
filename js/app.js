/* ================================================================
   app.js — Démarrage de l'app et navigation entre les écrans
   ----------------------------------------------------------------
   Chaque écran (js/ui/*.js) exporte :
     - rendu()   : renvoie le HTML de l'écran
     - actions   : { nomAction(el, event) { … } } déclenchées par data-action="nomAction"
     - changes   : { … } déclenchées par data-change (événement « change » des champs)
     - saisies   : { … } déclenchées par data-input (à chaque frappe)
   L'état de navigation est dans l'objet « etat » ci-dessous.
================================================================ */
import { charger } from './store.js';
import { chargerIllustrations } from './illustrations.js';
import * as runner from './runner.js';
import { reveiller, debloquer, estDebloque } from './audio.js';
import * as push from './push.js';
import { brancherEcran } from './ecran.js';

import * as accueil from './ui/accueil.js';
import * as editeur from './ui/editeur.js';
import * as biblio from './ui/biblio.js';
import * as recap from './ui/recap.js';
import * as seance from './ui/seance.js';
import * as coach from './coach.js';
import * as reglages from './ui/reglages.js';
import * as aide from './ui/aide.js';
import * as historique from './ui/historique.js';

const ECRANS = { accueil, editeur, biblio, recap, seance, coach, reglages, aide, historique };

// État de navigation (ce qui est affiché à l'écran)
export const etat = {
  ecran: 'accueil',
  precedent: 'accueil',  // pour le bouton retour du coach / de l'aide
  draft: null,           // séance en cours de modification
  sheetId: null,         // exo ou circuit dont la feuille de réglages est ouverte
  cible: null,           // id du circuit où ajouter des exercices (biblio)
  selection: [],         // clés sélectionnées dans la biblio (dans l'ordre)
  filtre: 'tout',
  recherche: '',
  recap: null,           // séance affichée dans le récap
  dossierSheet: null,    // dossier dont la feuille d'options est ouverte
};

const racine = () => document.getElementById('app');

/* ---------- Navigation ---------- */
export function aller(ecran, options = {}) {
  if (ecran !== etat.ecran) etat.precedent = etat.ecran;
  Object.assign(etat, options);
  etat.ecran = ecran;
  rendre(true);
}

// Redessine l'écran courant. nouveau = true : on remonte en haut de la page
export function rendre(nouveau = false) {
  const ancienScroll = nouveau ? 0 : (document.querySelector('#app .pdc-scroll')?.scrollTop || 0);
  const ancienFeuille = nouveau ? 0 : (document.querySelector('#app .feuille')?.scrollTop || 0);
  racine().innerHTML = ECRANS[etat.ecran].rendu();
  racine().dataset.ecran = etat.ecran;
  const sc = document.querySelector('#app .pdc-scroll');
  if (sc) sc.scrollTop = ancienScroll;
  const fe = document.querySelector('#app .feuille');
  if (fe) fe.scrollTop = ancienFeuille;
  ECRANS[etat.ecran].apresRendu?.();
}

/* ---------- Délégation des événements ---------- */
function trouverAction(nom) {
  const e = ECRANS[etat.ecran];
  return (e.actions && e.actions[nom]) || ACTIONS_GLOBALES[nom];
}

const ACTIONS_GLOBALES = {
  retour: () => aller('accueil', { sheetId: null }),
  allerHistorique: () => aller('historique'),
  allerReglages: () => aller('reglages'),
  allerAide: () => aller('aide'),
  allerCoach: () => aller('coach'),
};

document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-action]');
  if (!el || !racine().contains(el) && !el.closest('#hors-app')) return;
  const fn = trouverAction(el.dataset.action);
  if (fn) { ev.preventDefault(); fn(el, ev); }
});
document.addEventListener('change', ev => {
  const el = ev.target.closest('[data-change]');
  if (!el) return;
  const fn = ECRANS[etat.ecran].changes?.[el.dataset.change];
  if (fn) fn(el, ev);
});
document.addEventListener('input', ev => {
  const el = ev.target.closest('[data-input]');
  if (!el) return;
  const fn = ECRANS[etat.ecran].saisies?.[el.dataset.input];
  if (fn) fn(el, ev);
});
// Touche Entrée dans un champ = valider (ex : envoyer au coach)
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Enter') return;
  const el = ev.target.closest('[data-entree]');
  if (!el) return;
  const fn = trouverAction(el.dataset.entree);
  if (fn) { ev.preventDefault(); fn(el, ev); }
});

/* ---------- Son : débloqué au premier toucher ----------
   Sur iPhone, le son ne marche que s'il a été activé pendant un toucher.
   Si l'app a été rouverte au milieu d'une séance (pas de « C'est parti ! »),
   n'importe quel toucher réactive le son. */
['touchend', 'click'].forEach(t => document.addEventListener(t, () => {
  if (!estDebloque()) debloquer();
}, { capture: true, passive: true }));

/* ---------- Zéro zoom sur iPhone ---------- */
['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
let dernierToucher = 0;
document.addEventListener('touchend', e => {
  // Double-tap rapide : on empêche le zoom (sauf dans les champs)
  const t = Date.now();
  if (t - dernierToucher < 300 && !e.target.closest('input, textarea, select')) e.preventDefault();
  dernierToucher = t;
}, { passive: false });

/* ---------- Premier plan / arrière-plan ---------- */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    reveiller();
    push.annulerTout().then(() => { if (document.visibilityState === 'hidden') push.programmerSiBesoin(); });
    if (runner.run) {
      runner.tic();
      if (etat.ecran === 'seance') rendre();
      seance.reprendreVerrou();
    }
  } else {
    push.programmerSiBesoin();
  }
});
window.addEventListener('pagehide', () => push.programmerSiBesoin());

/* ---------- Hauteur de l'écran (app installée sur iPhone) ----------
   Bug d'iOS 26 dans l'app installée : la zone affichable devient parfois
   plus courte que l'écran (souvent après l'ouverture du clavier ou au
   retour dans l'app), et une bande vide apparaît en bas. Tout ce qui
   dépasse cette zone est coupé : on ne peut donc pas simplement donner
   à l'app la hauteur de l'écran.
   1. On « soigne » la zone : masquer puis réafficher #app force iOS à
      remesurer la fenêtre, qui reprend alors toute la hauteur de l'écran.
   2. Si iOS reste bloqué malgré tout, l'app prend la hauteur réellement
      visible (innerHeight) et on retire la marge du bas (--bas) d'autant,
      pour que les boutons ne remontent pas trop. */
const estInstallee = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const enPortrait = () => matchMedia('(orientation: portrait)').matches;
const clavierOuvert = () => !!document.activeElement?.matches?.('input, textarea, select');
let plusGrande = 0; // plus grande hauteur visible déjà vue (portrait)
let dernierEssai = 0; // hauteur au dernier « soin » raté (le filet du toucher n'insiste pas)

function hauteurAttendue() {
  return Math.max(plusGrande, enPortrait() ? screen.height : 0);
}

function soigner() {
  const app = racine();
  if (!app) return;
  const sc = app.querySelector('.pdc-scroll');
  const haut = sc ? sc.scrollTop : 0;
  app.style.display = 'none';
  void app.offsetHeight; // relayout immédiat, sans affichage entre les deux
  app.style.display = '';
  if (sc) sc.scrollTop = haut;
}

function ajusterHauteur(avecSoin = false) {
  const style = document.documentElement.style;
  document.documentElement.classList.toggle('installee', estInstallee());
  if (!estInstallee()) { style.removeProperty('--h-app'); style.removeProperty('--bas'); return; }
  if (enPortrait() && !clavierOuvert()) {
    if (avecSoin && window.innerHeight < hauteurAttendue() - 4) {
      soigner();
      dernierEssai = window.innerHeight < hauteurAttendue() - 4 ? window.innerHeight : 0;
    }
    plusGrande = Math.max(plusGrande, window.innerHeight);
  }
  const h = window.innerHeight;
  style.setProperty('--h-app', h + 'px');
  const manque = enPortrait() ? Math.round(screen.height - h) : 0;
  if (manque > 0 && !clavierOuvert()) style.setProperty('--bas', `max(0px, env(safe-area-inset-bottom, 0px) - ${manque}px)`);
  else style.removeProperty('--bas');
}
function reajusterBientot() {
  ajusterHauteur(true);
  setTimeout(() => ajusterHauteur(true), 350); // iOS met parfois à jour la hauteur un peu après
  setTimeout(() => ajusterHauteur(true), 1000);
}
window.addEventListener('orientationchange', () => { plusGrande = 0; dernierEssai = 0; reajusterBientot(); });
ajusterHauteur(true);
window.addEventListener('resize', () => ajusterHauteur());
window.visualViewport?.addEventListener('resize', () => ajusterHauteur());
window.addEventListener('pageshow', reajusterBientot);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reajusterBientot(); });
// Après la fermeture du clavier, iOS laisse parfois la page décalée et rétrécie
document.addEventListener('focusout', ev => {
  if (!ev.target.matches?.('input, textarea, select')) return;
  setTimeout(() => {
    if (clavierOuvert()) return; // passage d'un champ à l'autre
    window.scrollTo(0, 0);
    reajusterBientot();
  }, 150);
});
// La page est un peu plus haute que la fenêtre tant qu'iOS ne l'a pas agrandie :
// elle ne doit jamais défiler (l'app, fixée, reste en place de toute façon)
window.addEventListener('scroll', () => {
  if (window.scrollY !== 0 && !clavierOuvert()) window.scrollTo(0, 0);
}, { passive: true });
// Filet de sécurité : au premier toucher qui suit un rétrécissement
document.addEventListener('touchend', () => {
  if (estInstallee() && enPortrait() && !clavierOuvert() && window.innerHeight < hauteurAttendue() - 4
      && window.innerHeight !== dernierEssai) {
    setTimeout(() => ajusterHauteur(true), 50);
  }
}, { passive: true });

/* ---------- Démarrage ---------- */
async function demarrer() {
  try {
    await Promise.all([charger(), chargerIllustrations()]);
  } catch (e) {
    racine().innerHTML = '<p style="padding:40px 20px;color:#888">Impossible de charger les données. Vérifie ta connexion puis rouvre l’app.</p>';
    return;
  }
  // Une séance était en cours quand l'app a été fermée ? On la reprend.
  if (runner.restaurer()) {
    seance.brancher();
    aller('seance');
  } else {
    rendre(true);
  }
  brancherEcran();
  push.annulerTout();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
demarrer();
