/**
 * Cartes d'événement : offertes pendant quelques jours, jamais dans les packs ni à l'Atelier,
 * puis seulement par échange (distribution côté serveur, migration 20261210000000_advent_calendar).
 * L'illustration (public/cards/evenements/) occupe toute la carte, sous un cadre (`frame`) avec le
 * titre écrit par l'app, ou à bord perdu avec des vœux calligraphiés (`wish`) ; `back` est le dos de la carte.
 *
 * Appelé par scripts/build-catalog.mjs ; peut aussi être lancé seul (les numéros des cartes
 * déjà en circulation ne bougent pas) :
 *   node scripts/catalog/events.mjs && node scripts/catalog/english.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { writeSeed } from './seed.mjs'

/** Cadre posé sur l'illustration et dos des cartes de Noël */
const CHRISTMAS = { frame: '/cards/evenements/cadre-sapin.webp', back: '/cards/evenements/dos-noel.jpg' }

export const eventCards = () => [
  {
    id: 'n-2026',
    type: 'event',
    rarity: 'epic',
    name: 'Noël 2026',
    sub: 'Noël au paddock',
    years: [2026, 2026],
    color: '#5AD1FF',
    text: "Cachée dans la dernière case du calendrier de l'avent 2026 : elle ne se trouve dans aucun pack, seulement par échange une fois Noël passé.",
    quote: null,
    photo: { url: '/cards/evenements/noel-2026.jpg' },
    ...CHRISTMAS,
  },
  {
    id: 'n-2026-24',
    type: 'event',
    rarity: 'epic',
    name: 'Réveillon 2026',
    sub: 'Noël au paddock',
    years: [2026, 2026],
    color: '#C77DFF',
    text: "Cachée dans la case 24 du calendrier de l'avent 2026 : elle ne se trouve dans aucun pack, seulement par échange une fois Noël passé.",
    quote: null,
    photo: { url: '/cards/evenements/reveillon-2026.jpg' },
    ...CHRISTMAS,
  },
  {
    id: 'n-2027',
    type: 'event',
    rarity: 'epic',
    name: 'Nouvel An 2027',
    sub: 'Le paddock en fête',
    years: [2027, 2027],
    color: '#E8C15A',
    text: 'Offerte du 1er au 3 janvier 2027 pour fêter la nouvelle année : elle ne se trouve dans aucun pack, seulement par échange ensuite.',
    quote: null,
    photo: { url: '/cards/evenements/nouvel-an-2027.jpg' },
    wish: 'Bonne année',
    back: '/cards/evenements/dos-nouvel-an.jpg',
  },
]

// Lancement direct : remplace les cartes d'événement dans le catalogue existant, puis régénère le seed
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = fileURLToPath(new URL('../..', import.meta.url))
  const path = `${root}src/data/catalog.json`
  const catalog = JSON.parse(readFileSync(path, 'utf8'))
  const known = new Map(catalog.cards.filter((c) => c.type === 'event').map((c) => [c.id, c.n]))
  let last = Math.max(...catalog.cards.map((c) => c.n))
  const events = eventCards()
  for (const c of events) c.n = known.get(c.id) ?? ++last
  catalog.cards = [...catalog.cards.filter((c) => c.type !== 'event'), ...events].sort((a, b) => a.n - b.n)
  writeFileSync(path, JSON.stringify(catalog))
  writeSeed(root, catalog.cards, catalog.albums)
  console.log(`${events.length} carte(s) d'événement : ${events.map((c) => `${c.id} #${c.n}`).join(', ')}`)
}
