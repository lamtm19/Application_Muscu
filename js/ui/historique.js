/* ================================================================
   ui/historique.js — Calendrier des séances faites + liste
   Les jours où une séance a été faite sont surlignés en jaune.
   Toucher un jour : la liste n'affiche que les séances de ce jour.
================================================================ */
import { rendre, aller } from '../app.js';
import { donnees } from '../store.js';
import { enMinutes } from '../model.js';
import { entete, esc, dateLisible } from './commun.js';

const JOURS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const cleJour = d => d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();

let mois = null;        // 1er jour du mois affiché
let jourChoisi = null;  // cleJour du jour touché (ou null : tout le mois)

const FLECHE = d => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"></path></svg>`;

export function rendu() {
  const h = donnees.historique.filter(x => x && Number.isFinite(new Date(x.date).getTime()));
  if (!mois) { const n = new Date(); mois = new Date(n.getFullYear(), n.getMonth(), 1); }

  // Séances par jour
  const parJour = new Map();
  h.forEach(x => { const k = cleJour(new Date(x.date)); parJour.set(k, (parJour.get(k) || []).concat(x)); });

  // Grille du mois (semaine du lundi au dimanche)
  const an = mois.getFullYear(), m = mois.getMonth();
  const nbJours = new Date(an, m + 1, 0).getDate();
  const decalage = (mois.getDay() + 6) % 7;
  const auj = cleJour(new Date());
  let cases = '';
  for (let i = 0; i < decalage; i++) cases += '<span></span>';
  for (let j = 1; j <= nbJours; j++) {
    const k = cleJour(new Date(an, m, j));
    const nb = (parJour.get(k) || []).length;
    const classes = ['jour', nb ? 'fait' : '', k === auj ? 'auj' : '', k === jourChoisi ? 'choisi' : ''].filter(Boolean).join(' ');
    cases += nb
      ? `<button class="${classes}" data-action="choisirJour" data-k="${k}" aria-label="${j} : ${nb} séance${nb > 1 ? 's' : ''}">${j}${nb > 1 ? `<i>${nb}</i>` : ''}</button>`
      : `<span class="${classes}">${j}</span>`;
  }

  // Résumé du mois
  const duMois = h.filter(x => { const d = new Date(x.date); return d.getFullYear() === an && d.getMonth() === m; });
  const minutes = duMois.reduce((a, x) => a + (x.duree || 0), 0);
  const titreMois = mois.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const n = new Date();
  const moisSuivantFutur = an > n.getFullYear() || (an === n.getFullYear() && m >= n.getMonth());

  // Liste : le jour touché, sinon les dernières séances
  const liste = jourChoisi ? (parJour.get(jourChoisi) || []) : h;
  const lignes = liste.map(x => `<div class="ligne-histo">
        <div class="pile3"><span class="label-fort">${esc(x.nom)}</span><span class="gris13">${dateLisible(x.date)}</span></div>
        <span class="histo-duree">${enMinutes(x.duree || 0)}</span>
      </div>`).join('');

  return `<div class="ecran">
    ${entete('Historique')}
    <div class="pdc-scroll contenu-page g10">
      <div class="calendrier">
        <div class="cal-haut">
          <button class="btn-carre petit" aria-label="Mois précédent" data-action="moisPrecedent">${FLECHE('M15 5l-7 7 7 7')}</button>
          <span class="cal-titre">${esc(titreMois)}</span>
          <button class="btn-carre petit" aria-label="Mois suivant" data-action="moisSuivant" ${moisSuivantFutur ? 'disabled' : ''}>${FLECHE('M9 5l7 7-7 7')}</button>
        </div>
        <div class="cal-grille">${JOURS.map(j => `<span class="cal-jour-sem">${j}</span>`).join('')}${cases}</div>
        <div class="cal-bilan">
          <span><strong>${duMois.length}</strong> séance${duMois.length > 1 ? 's' : ''} ce mois</span>
          <span><strong>${enMinutes(minutes)}</strong> d’entraînement</span>
        </div>
      </div>
      <div class="ligne-entre">
        <h2 class="sous-titre">${jourChoisi ? 'CE JOUR-LÀ' : 'DERNIÈRES SÉANCES'}</h2>
        ${jourChoisi ? '<button class="lien-jaune" data-action="toutAfficher">Tout afficher</button>' : ''}
      </div>
      ${h.length ? lignes : '<p class="vide">Ton historique apparaîtra ici après ta première séance.</p>'}
    </div>
  </div>`;
}

export const actions = {
  // Le bouton retour remet le calendrier sur le mois en cours pour la prochaine visite
  retour: () => { mois = null; jourChoisi = null; aller('accueil', { sheetId: null }); },
  moisPrecedent: () => { mois = new Date(mois.getFullYear(), mois.getMonth() - 1, 1); jourChoisi = null; rendre(); },
  moisSuivant: () => { mois = new Date(mois.getFullYear(), mois.getMonth() + 1, 1); jourChoisi = null; rendre(); },
  choisirJour: el => { jourChoisi = jourChoisi === el.dataset.k ? null : el.dataset.k; rendre(); },
  toutAfficher: () => { jourChoisi = null; rendre(); },
};
