<template>
  <div
    ref="root"
    class="f1card"
    :class="[locked ? 'locked' : `r-${card.rarity}`, { 'face-down': faceDown, tilt: interactive && !locked, zoomable: canZoom, [`finish-${finish}`]: finish && !locked, edition: editionLabel, 'is-masterpiece': isMasterpiece, 'is-poster': isPoster, 'is-fullart': isFullArt, 'is-event': isEvent, 'is-bare': isEvent && !card.frame, 'is-playing': isFullArt && card.type === 'playing_card', thick: edge }]"
    :style="locked ? null : { '--tc': card.color, ...(isEvent && { '--ev-frame': card.frame ? `url('${card.frame}')` : 'none', '--ev-back': `url('${card.back}')` }) }"
    @pointermove="onMove"
    @pointerleave="onLeave"
    @click="zoom"
  >
    <div class="inner">
      <!-- Tranche (carte épaisse) -->
      <div v-if="edge" class="edge" aria-hidden="true">
        <i v-for="(w, i) in edge" :key="i" :style="w" />
      </div>
      <!-- Recto -->
      <div class="face front">
        <div v-if="locked" class="locked-face">
          <span class="locked-num">#{{ String(card.n).padStart(4, '0') }}</span>
        </div>
        <!-- Chef-d'œuvre : la peinture en pleine carte, effet toile, cadre doré Louis XV et cartel -->
        <div v-else-if="isMasterpiece" class="masterpiece">
          <div class="mp-canvas">
            <img :src="card.photo.url" alt="" loading="lazy" draggable="false" />
          </div>
          <img class="mp-frame" src="/cards/chefs-d-oeuvre/cadre-louis-xv.webp" alt="" draggable="false" />
          <span class="mp-rarity">{{ RARITY_LABEL[card.rarity] }}</span>
          <div class="mp-plaque">
            <b>{{ card.name }}</b>
            <span>{{ card.sub }} · {{ yearsLabel }} · {{ seriesLabel }}</span>
          </div>
        </div>
        <!-- Affiche d'époque : l'affiche scotchée au mur, titre Art déco dans sa marge -->
        <div v-else-if="isPoster" class="poster">
          <div class="pt-sheet">
            <img :src="card.photo.url" alt="" loading="lazy" draggable="false" />
            <div class="pt-title">
              <span class="pt-kicker">{{ card.poster.kicker }}</span>
              <span class="pt-name">{{ card.poster.title }}</span>
              <span class="pt-date">{{ posterDate }}</span>
            </div>
          </div>
          <span class="pt-tape t1"></span><span class="pt-tape t2"></span><span class="pt-tape t3"></span><span class="pt-tape t4"></span>
          <span class="pt-foot">{{ $t('common.round', { n: card.poster.round }) }} · #{{ String(card.n).padStart(4, '0') }}</span>
          <span class="pt-rarity">{{ RARITY_LABEL[card.rarity] }}</span>
        </div>
        <!-- Carte d'événement : illustration avec cadre et titre, ou à bord perdu avec des vœux -->
        <div v-else-if="isEvent" class="event">
          <img :src="card.photo.url" alt="" loading="lazy" draggable="false" />
          <span v-if="card.wish" class="ev-wish" :class="{ long: card.wish.length > 12 }">{{ card.wish }}</span>
          <span class="ev-rarity">{{ RARITY_LABEL[card.rarity] }}</span>
          <div v-if="card.frame" class="ev-title" :class="{ long: card.name.length > 12, longer: card.name.length > 16 }">
            <b>{{ card.name.replace(/ \d+$/, '') }}</b>
            <span>{{ yearsLabel }} · {{ card.sub }}</span>
          </div>
        </div>
        <!-- Vitrail et carte à jouer : l'illustration contient déjà son cadre et son titre -->
        <div v-else-if="isFullArt" class="fullart" :class="`fa-${card.type}`">
          <img class="fa-art" :src="card.photo.url" alt="" loading="lazy" draggable="false" />
          <!-- Vitrail numéroté : numéro estampé à chaud, façon foil -->
          <span v-if="card.printRun" class="serial" :class="{ myth: card.rarity === 'mythic' }">
            <b>{{ serialLabel }}</b>
          </span>
        </div>
        <div v-else class="frame">
          <div class="body">
            <div class="top">
              <span>{{ TYPE_LABEL[card.type] }}</span>
              <span class="rarity">{{ RARITY_LABEL[card.rarity] }}</span>
            </div>

            <div class="art">
              <img v-if="hasPhoto" :src="card.photo.url" alt="" loading="lazy" draggable="false" @error="photoFailed = true" />
              <CircuitMap v-else-if="hasCircuit" :circuit-id="card.circuitId" small class="art-circuit" />
              <template v-else>
                <div v-if="card.type === 'moment' && card.quote" class="art-quote">« {{ card.quote }} »</div>
                <div v-else class="art-mono">{{ monogram }}</div>
              </template>
              <div v-if="card.type === 'moment' && card.quote && hasPhoto" class="art-quote on-photo">« {{ card.quote }} »</div>
              <CircuitMap v-if="hasPhoto && hasCircuit" :circuit-id="card.circuitId" small class="art-circuit badge" />
              <span v-if="card.number" class="art-number">{{ card.number }}</span>
              <span class="years">{{ yearsLabel }}</span>
              <span v-if="editionLabel" class="edition-stamp">{{ $t('race.winner') }}<br />{{ editionLabel }}</span>
            </div>

            <div class="name">{{ card.name }}</div>
            <div class="sub">
              <img v-if="card.flag" :src="`https://flagcdn.com/${card.flag}.svg`" alt="" class="flag" draggable="false" />
              <span>{{ subLabel }}</span>
              <span v-if="teamName" class="team-tag">{{ teamName }}</span>
            </div>

            <div class="stats">
              <div v-for="s in stats" :key="s.label"><b>{{ s.value }}</b>{{ s.label }}</div>
            </div>

            <div class="foot">
              <span>#{{ String(card.n).padStart(4, '0') }}<span v-if="count > 1" class="foot-count">×{{ count }}</span></span>
              <span v-if="finish" class="finish-tag">{{ FINISH_LABEL[finish] }}</span>
              <span v-else>DEVOSI</span>
            </div>
          </div>
        </div>
        <div v-if="holo && !locked" class="holo"></div>
        <div v-if="finish && !locked" class="sheen"></div>
        <span v-if="isNew" class="new">{{ $t('f1card.new') }}</span>
        <!-- Exemplaires : dans le pied des cartes classiques, sur l'image pour les séries pleine carte -->
        <span v-if="count > 1 && (isMasterpiece || isPoster || isFullArt || isEvent)" class="count">×{{ count }}</span>
      </div>

      <!-- Verso -->
      <div class="face back">
        <!-- Vitraux et jeu de cartes : leur propre dos (visible avant le retournement d'un pack) -->
        <div v-if="specialBack" class="back-art fullart" :class="`fa-${card.type}`">
          <img class="fa-art" :src="specialBack" alt="" draggable="false" />
        </div>
        <div v-else class="back-body">
          <span class="back-logo"><span>D</span>EVOSI</span>
          <span class="back-sub">F1 COLLECTION</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import CircuitMap from '@/components/CircuitMap.vue'
import { RARITY_LABEL, TYPE_LABEL, useCollectionStore } from '@/stores/collectionStore'
import { t } from '@/i18n'
import { driverTeamName, gpLabel, gpShort } from '@/utils/cards'
import { getNationalityLabel } from '@/data/nationalities'
import circuits from '@/data/circuits.json'
import { useCardViewer } from '@/composables/useCardViewer'

const props = defineProps({
  card: { type: Object, required: true },
  faceDown: { type: Boolean, default: false },
  /** Carte non possédée : seul le numéro est visible */
  locked: { type: Boolean, default: false },
  isNew: { type: Boolean, default: false },
  count: { type: Number, default: 0 },
  /** Inclinaison et reflets au survol */
  interactive: { type: Boolean, default: true },
  /** Finition débloquée : 0 standard, 1 Chrome, 2 Or */
  finish: { type: Number, default: 0 },
  /** Clic : ouvre la carte en plein écran (désactivé là où le clic sert déjà, ex. ouverture de pack) */
  zoomable: { type: Boolean, default: true },
  /** Cartes voisines dans la visionneuse (flèches) et finitions d'un autre joueur */
  zoomList: { type: Array, default: null },
  zoomFinishes: { type: Object, default: null },
  /** Numéro de l'exemplaire (vitraux) : par défaut celui du tirage, sinon le plus petit possédé */
  serial: { type: Number, default: undefined },
  /** Épaisseur de vraie carte (tranche visible en rotation) : visionneuse et ouvertures */
  thick: { type: Boolean, default: false },
})

const viewer = useCardViewer()
const col = useCollectionStore()
const teamName = computed(() => driverTeamName(props.card, col.byId))
const canZoom = computed(() => props.zoomable && !props.locked && !props.faceDown)

function zoom() {
  if (!canZoom.value) return
  viewer.open(props.card, { list: props.zoomList ?? [], finishes: props.zoomFinishes, finish: props.finish })
}

const FINISH_LABEL = { 1: t('finish.1'), 2: t('finish.2') }

const root = ref(null)
const photoFailed = ref(false)

const holo = computed(() => ['epic', 'legendary', 'mythic'].includes(props.card.rarity))

const isMasterpiece = computed(() => !props.locked && props.card.type === 'masterpiece')
const isPoster = computed(() => !props.locked && props.card.type === 'poster')
const isEvent = computed(() => !props.locked && props.card.type === 'event')
const isFullArt = computed(() => !props.locked && ['stained_glass', 'playing_card'].includes(props.card.type))
const BACKS = { stained_glass: '/cards/vitraux/dos.jpg', playing_card: '/cards/jeu/dos.jpg' }
const specialBack = computed(() => (isFullArt.value ? BACKS[props.card.type] : null))

/* ---------- Épaisseur : tranche de carton visible quand la carte pivote ---------- */
/*
 * La tranche fait le tour de la carte : côtés droits et coins arrondis découpés en segments,
 * chacun posé perpendiculairement à la carte. Les mesures suivent la face de chaque type
 * (en cqw : la carte fait 100 de large et 140 de haut).
 */
const EDGE_SEG = 6
const edgeCache = new Map()
function edgeWalls(x0, w, r) {
  const key = `${x0}-${w}-${r}`
  if (edgeCache.has(key)) return edgeCache.get(key)
  const h = 140
  const pts = []
  const arc = (cx, cy, a0) => {
    for (let k = 0; k <= EDGE_SEG; k++) {
      const a = a0 + (Math.PI / 2) * (k / EDGE_SEG)
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
    }
  }
  arc(x0 + w - r, r, -Math.PI / 2)
  arc(x0 + w - r, h - r, 0)
  arc(x0 + r, h - r, Math.PI / 2)
  arc(x0 + r, r, Math.PI)
  const walls = []
  pts.forEach(([x1, y1], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length]
    const len = Math.hypot(x2 - x1, y2 - y1)
    if (len < 0.01) return
    const a = Math.atan2(y2 - y1, x2 - x1)
    walls.push({
      left: `${(x1 + x2) / 2}cqw`,
      top: `${(y1 + y2) / 2}cqw`,
      width: `${len + 0.3}cqw`,
      transform: `translate(-50%, -50%) rotateZ(${a.toFixed(4)}rad) rotateX(90deg)`,
      // Ombrage léger selon l'orientation du bord (lumière venant d'en haut à gauche)
      filter: `brightness(${(0.78 + 0.22 * Math.cos(a - Math.PI * 1.25)).toFixed(3)})`,
    })
  })
  edgeCache.set(key, walls)
  return walls
}
const edge = computed(() => {
  if (!props.thick || props.locked) return null
  if (isFullArt.value) return edgeWalls(3.33, 93.34, props.card.type === 'playing_card' ? 7 : 2.4)
  if (isMasterpiece.value) return edgeWalls(0, 100, 2)
  if (isPoster.value) return edgeWalls(0, 100, 2.4)
  return edgeWalls(0, 100, 6)
})
/** Vitrail : « 07/25 » ; « /25 » quand le numéro n'est pas connu (carte d'un autre joueur) */
const serialLabel = computed(() => {
  const total = props.card.printRun
  const n = props.serial ?? props.card.serial ?? col.serials.get(props.card.id)?.[0]
  return n ? `${String(n).padStart(String(total).length, '0')}/${total}` : `/${total}`
})
/** Date de course façon affiche : « 1 · XI · 2026 » */
const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
const posterDate = computed(() => {
  const [y, m, d] = (props.card.poster?.date ?? '').split('-').map(Number)
  return y ? `${d} · ${ROMAN_MONTHS[m - 1]} · ${y}` : ''
})

/** Numéro dans la série des Chefs-d'œuvre : « 04/13 » */
const seriesLabel = computed(() => {
  const s = props.card.series
  return s ? `${String(s.index).padStart(2, '0')}/${s.total}` : ''
})

const hasPhoto = computed(() => Boolean(props.card.photo) && !photoFailed.value)
// Grands Prix : photo du vainqueur pendant ce GP, sinon le tracé du circuit (en médaillon sur la photo)
const hasCircuit = computed(() => props.card.type === 'gp' && Boolean(circuits[props.card.circuitId]))

const monogram = computed(() =>
  props.card.name
    .split(/\s+/)
    .filter((w) => /^[A-ZÀ-Ö]/i.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase(),
)

/** Édition vainqueur : « GP de Monaco » 2026 → « Monaco 2026 » */
const editionLabel = computed(() => {
  const e = !props.locked && props.card.edition
  return e ? `${gpShort(gpLabel(e.name ?? 'GP'))} ${e.season}` : ''
})

const yearsLabel = computed(() => {
  const [a, b] = props.card.years ?? []
  if (!a) return ''
  return a === b ? String(a) : `${a}–${b}`
})

const subLabel = computed(() =>
  props.card.type === 'driver' || props.card.type === 'team' ? getNationalityLabel(props.card.sub) : props.card.sub,
)

const stats = computed(() => {
  const s = props.card.stats ?? {}
  switch (props.card.type) {
    case 'driver':
      return [
        { label: t('f1card.titles'), value: s.titles },
        { label: t('f1card.wins'), value: s.wins },
        { label: t('f1card.podiums'), value: s.podiums },
      ]
    case 'team':
      return [
        { label: t('f1card.titles'), value: s.titles },
        { label: t('f1card.wins'), value: s.wins },
        { label: t('f1card.seasons'), value: s.seasons },
      ]
    case 'gp':
      return [{ label: s.team, value: s.winner }]
    default:
      return []
  }
})

/** Inclinaison 3D et position du reflet holographique */
function onMove(e) {
  // Carte retirée de la page pendant le mouvement (transition, rechargement) : rien à incliner
  if (!props.interactive || props.faceDown || !root.value) return
  const r = root.value.getBoundingClientRect()
  const x = (e.clientX - r.left) / r.width
  const y = (e.clientY - r.top) / r.height
  root.value.style.setProperty('--rx', `${(0.5 - y) * 14}deg`)
  root.value.style.setProperty('--ry', `${(x - 0.5) * 16}deg`)
  root.value.style.setProperty('--mx', `${x * 100}%`)
  root.value.style.setProperty('--my', `${y * 100}%`)
}

function onLeave() {
  root.value?.style.setProperty('--rx', '0deg')
  root.value?.style.setProperty('--ry', '0deg')
}
</script>

<style scoped>
.f1card {
  --c: #8a8f98;
  --rx: 0deg;
  --ry: 0deg;
  --mx: 50%;
  --my: 50%;
  position: relative;
  aspect-ratio: 5 / 7;
  container-type: inline-size;
  perspective: 900px;
  user-select: none;
}

.zoomable { cursor: zoom-in; }

.r-rare { --c: #3b82f6; }
.r-epic { --c: #a855f7; }
.r-legendary { --c: #e8c15a; }
.r-mythic { --c: #ff4fd8; }

.inner {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
  transform: rotateX(var(--rx)) rotateY(var(--ry));
  transition: transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.tilt:hover .inner { transition-duration: 0.12s; }
.face-down .inner { transform: rotateY(180deg); }

.face {
  position: absolute;
  inset: 0;
  border-radius: 6cqw;
  backface-visibility: hidden;
  overflow: hidden;
}

.back { transform: rotateY(180deg); }

/* Carte épaisse : recto et verso écartés de l'épaisseur, tranche crème à âme noire entre les deux */
.thick { --thick: 4px; }
.thick .front { transform: translateZ(calc(var(--thick) / 2)); }
.thick .back { transform: rotateY(180deg) translateZ(calc(var(--thick) / 2)); }

.edge {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
  pointer-events: none;
}

.edge i {
  position: absolute;
  height: var(--thick);
  background: linear-gradient(to bottom, #e9e4d8 0 38%, #1e1e1e 38% 62%, #e9e4d8 62%);
}

/*
 * Carte face cachée : le recto est masqué explicitement. Firefox laisse sinon apparaître
 * à travers le verso les éléments du recto qui ont un z-index (années, médaillon du circuit).
 * Le changement se fait vers le milieu du retournement (rotation de 0,6 s).
 */
.front { transition: visibility 0s linear 0.12s; }
.face-down .front { visibility: hidden; }

/* ---------- Recto ---------- */
.frame {
  height: 100%;
  padding: 3.5cqw;
  border-radius: inherit;
  background: linear-gradient(155deg, var(--c), color-mix(in srgb, var(--c) 35%, #0d0e11) 45%, var(--c));
}

.r-mythic .frame {
  background: conic-gradient(from var(--spin, 0deg), #ff4fd8, #5ad1ff, #ffe066, #7dff9b, #ff4fd8);
  animation: spin 6s linear infinite;
}

@property --spin {
  syntax: '<angle>';
  inherits: false;
  initial-value: 0deg;
}

@keyframes spin {
  to { --spin: 360deg; }
}

.body {
  height: 100%;
  display: flex;
  flex-direction: column;
  border-radius: 4cqw;
  background: #101114;
  overflow: hidden;
}

.top {
  display: flex;
  justify-content: space-between;
  padding: 2.6cqw 3.6cqw;
  font-size: 5cqw;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.75);
}

.rarity { color: var(--c); filter: brightness(1.25); }

.art {
  position: relative;
  flex: 1;
  min-height: 0;
  display: grid;
  place-items: center;
  overflow: hidden;
  background:
    radial-gradient(circle at 50% 80%, color-mix(in srgb, var(--tc) 55%, transparent), transparent 70%),
    #16181c;
}

.art img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 22%;
}

.art::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 55%, rgba(16, 17, 20, 0.95));
  pointer-events: none;
}

.art-mono {
  font-size: 26cqw;
  font-weight: 900;
  font-style: italic;
  color: color-mix(in srgb, var(--tc) 70%, #fff);
  opacity: 0.9;
}

.art-circuit {
  width: 80%;
  height: 70%;
}

.art-circuit.badge {
  position: absolute;
  right: 3cqw;
  bottom: 3cqw;
  z-index: 1;
  width: 24cqw;
  height: 18cqw;
  filter: drop-shadow(0 1px 4px rgba(0, 0, 0, 0.9));
}

.art-circuit :deep(.track-line) { stroke: #fff; }
.art-circuit :deep(.track-base) { stroke: color-mix(in srgb, var(--tc) 60%, transparent); }

.art-quote {
  padding: 0 7cqw;
  font-size: 6.4cqw;
  font-style: italic;
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
  color: #fff;
}

.art-quote.on-photo {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 4cqw;
  z-index: 1;
  font-size: 5.6cqw;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.9);
}

.art-number {
  position: absolute;
  right: 3cqw;
  bottom: 1cqw;
  z-index: 1;
  font-family: 'JetBrains Mono', monospace;
  font-size: 13cqw;
  font-weight: 700;
  color: #fff;
  opacity: 0.35;
}

.years {
  position: absolute;
  left: 3cqw;
  top: 3cqw;
  z-index: 1;
  padding: 0.8cqw 2.4cqw;
  border-radius: 99px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 4.4cqw;
  font-weight: 700;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
}

.edition-stamp {
  position: absolute;
  right: 3cqw;
  top: 14cqw;
  z-index: 2;
  padding: 1cqw 2.4cqw;
  border: 0.7cqw solid #e8c15a;
  border-radius: 1.6cqw;
  transform: rotate(-10deg);
  font-size: 4cqw;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.04em;
  text-align: center;
  text-transform: uppercase;
  color: #ffd65a;
  background: rgb(14 15 18 / 0.82);
  box-shadow: 0 0 3cqw rgb(232 193 90 / 0.45);
}

.edition .frame {
  background: linear-gradient(155deg, #ffd65a, color-mix(in srgb, var(--c) 35%, #0d0e11) 45%, #e8c15a);
}

.name {
  padding: 2cqw 3.6cqw 0;
  font-size: 8.4cqw;
  font-weight: 900;
  line-height: 1;
  text-transform: uppercase;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sub {
  display: flex;
  align-items: center;
  gap: 1.6cqw;
  padding: 1cqw 3.6cqw 0;
  font-size: 4.6cqw;
  color: rgba(255, 255, 255, 0.6);
  white-space: nowrap;
  overflow: hidden;
}

.sub span { overflow: hidden; text-overflow: ellipsis; }

/* Écurie du pilote : prioritaire sur la nationalité quand la place manque */
.sub .team-tag {
  flex-shrink: 0;
  max-width: 55%;
  margin-left: auto;
  padding: 0.4cqw 1.8cqw;
  border-radius: 99px;
  font-weight: 700;
  color: #fff;
  background: color-mix(in srgb, var(--tc) 45%, rgb(0 0 0 / 0.5));
}
.flag { width: 5.6cqw; height: 4cqw; object-fit: cover; border-radius: 0.6cqw; flex-shrink: 0; }

.stats {
  display: flex;
  justify-content: space-between;
  gap: 2cqw;
  padding: 2cqw 3.6cqw 0;
  font-size: 4cqw;
  color: rgba(255, 255, 255, 0.55);
  min-height: 9cqw;
}

.stats div { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }

.stats b {
  display: block;
  font-family: 'JetBrains Mono', monospace;
  font-size: 6cqw;
  color: #fff;
  overflow: hidden;
  text-overflow: ellipsis;
}

.foot {
  display: flex;
  justify-content: space-between;
  padding: 1.6cqw 3.6cqw 2.4cqw;
  font-family: 'JetBrains Mono', monospace;
  font-size: 3.8cqw;
  color: rgba(255, 255, 255, 0.35);
}

/* Nombre d'exemplaires, à côté du numéro */
.foot-count {
  margin-left: 2cqw;
  padding: 0.2cqw 1.8cqw;
  border-radius: 99px;
  font-weight: 700;
  color: #fff;
  background: rgba(255, 255, 255, 0.14);
}

/* ---------- Chef-d'œuvre ---------- */
.is-masterpiece .face { border-radius: 2cqw; }

.masterpiece {
  position: relative;
  height: 100%;
  background: #1a1206;
}

/* Ouverture du cadre (46/500 en largeur, 46/700 en hauteur), un peu recouverte par les moulures */
.mp-canvas {
  position: absolute;
  inset: 6.1% 8.6%;
  overflow: hidden;
  background: #16181c;
}

.mp-canvas img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* Effet toile et ombre portée du cadre */
.mp-canvas::before,
.mp-canvas::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.mp-canvas::before {
  z-index: 1;
  opacity: 0.22;
  mix-blend-mode: overlay;
  background-image:
    repeating-linear-gradient(0deg, rgb(255 255 255 / 0.5) 0 1px, transparent 1px 3px),
    repeating-linear-gradient(90deg, rgb(0 0 0 / 0.5) 0 1px, transparent 1px 3px);
}

.mp-canvas::after {
  z-index: 1;
  box-shadow: inset 0 2cqw 4cqw rgb(0 0 0 / 0.7), inset 0 0 1.4cqw rgb(0 0 0 / 0.6);
}

.mp-frame {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.mp-rarity {
  position: absolute;
  top: 9.4cqw;
  left: 11.5cqw;
  padding: 0.4cqw 1.8cqw;
  border-radius: 0.6cqw;
  font-size: 3cqw;
  font-weight: 900;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #fff;
  background: color-mix(in srgb, var(--c) 70%, #000);
  box-shadow: 0 0 1.6cqw color-mix(in srgb, var(--c) 70%, transparent);
}

.mp-plaque {
  position: absolute;
  left: 50%;
  bottom: 1.3cqw;
  transform: translateX(-50%);
  min-width: 44%;
  max-width: 76%;
  padding: 0.8cqw 3cqw 1cqw;
  border: 0.45cqw solid #d6b25a;
  border-radius: 0.8cqw;
  text-align: center;
  white-space: nowrap;
  background: linear-gradient(180deg, #1c1c1c, #050505);
  box-shadow: 0 0.6cqw 1.6cqw rgb(0 0 0 / 0.7);
}

.mp-plaque b,
.mp-plaque span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mp-plaque b {
  font-family: 'Playfair Display', Georgia, serif;
  font-size: 4.6cqw;
  font-style: italic;
  line-height: 1.05;
  color: #f3d27a;
}

.mp-plaque span {
  margin-top: 0.2cqw;
  font-size: 2.5cqw;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #b9a46a;
}

/* ---------- Carte d'événement ---------- */
.event {
  position: relative;
  height: 100%;
  overflow: hidden;
  border-radius: inherit;
  background: #07102a;
}

/* Un peu réduite pour que le cadre ne mange pas les bords du dessin */
.event img {
  position: absolute;
  top: 7cqw;
  left: 3.5cqw;
  width: 93cqw;
  height: 130cqw;
  object-fit: cover;
}

/* Bas assombri pour le titre */
.event::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  background: linear-gradient(0deg, rgb(5 14 38 / 0.95), rgb(5 14 38 / 0.72) 22%, transparent 42%);
}

/* Cadre de l'événement, posé par-dessus l'illustration */
.event::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  background: var(--ev-frame) center / 100% 100%;
}

.ev-rarity {
  position: absolute;
  bottom: 3cqw;
  left: 50%;
  z-index: 3;
  transform: translateX(-50%);
  padding: 0.8cqw 2.6cqw;
  border-radius: 99px;
  font-size: 3cqw;
  font-weight: 900;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #fff;
  background: var(--c);
  box-shadow: 0 0.6cqw 2cqw rgb(5 12 28 / 0.5);
}

.ev-title {
  position: absolute;
  left: 7cqw;
  right: 7cqw;
  bottom: 13cqw;
  z-index: 3;
  text-align: center;
  text-transform: uppercase;
}

.ev-title b {
  display: block;
  padding-top: 0.12em;
  font-size: 19cqw;
  font-weight: 900;
  font-style: italic;
  line-height: 1;
  letter-spacing: -0.03em;
  background: linear-gradient(180deg, #fff6d8 20%, #f0cf7a 55%, #c8962c);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

/* Titres longs (« Réveillon », « Christmas Eve ») */
.ev-title.long b { font-size: 14.5cqw; }
.ev-title.longer b { font-size: 10.8cqw; }
.ev-title span { display: block; margin-top: 1.6cqw; line-height: 1.2; font-size: 3.8cqw; font-weight: 700; letter-spacing: 0.12em; color: #fbe9bd; }

/* ---------- Vitrail et carte à jouer : illustration en pleine carte ---------- */
/*
 * Les illustrations sont en 2:3, un peu plus étroites que l'emplacement en 5:7 : la carte
 * garde leur format (centrée) plutôt que d'ajouter des bandes sur les côtés
 */
.is-fullart .face {
  inset: 0 3.33%;
  border-radius: 2.4cqw;
}

.fullart {
  position: relative;
  height: 100%;
  overflow: hidden;
}

/* Illustrations en 2:3 dans une carte en 5:7 : posées entières sur un fond assorti */
.fullart img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.fa-stained_glass { background: #0d0a07; }

/*
 * Carte à jouer : coins arrondis un peu plus que ceux de l'image (rayon d'environ 44 px
 * sur 720, soit 5,7cqw) pour en masquer les angles blancs
 */
.is-playing .face { border-radius: 7cqw; }

/* Dos des séries illustrées : l'image seule, sans la bordure du dos Devosi */
.is-fullart .back {
  border: none;
  background: none;
}

.fullart .fa-art { object-fit: cover; }

/* Numéro estampé à chaud, reflet qui balaie (Mythique : foil irisé) */
.serial {
  position: absolute;
  top: 4.4cqw;
  right: 4.4cqw;
  z-index: 2;
  padding: 1cqw 2.8cqw;
  border-radius: 1.2cqw;
  background: rgb(10 10 12 / 0.82);
  border: 0.4cqw solid #e8c15a;
  box-shadow: 0 0.8cqw 2cqw rgb(0 0 0 / 0.8);
}

.serial b {
  display: block;
  font: 900 6cqw/1 'Titillium Web', sans-serif;
  letter-spacing: 0.04em;
  color: transparent;
  background: linear-gradient(110deg, #a07414, #ffe9a0 30%, #c8962c 45%, #fff3c4 60%, #a07414 80%);
  background-size: 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  animation: serial-shine 3s linear infinite;
}

.serial.myth { border-color: #ff4fd8; }
.serial.myth b { background-image: linear-gradient(110deg, #ff4fd8, #5ad1ff 25%, #ffe066 50%, #7dff9b 75%, #ff4fd8); }

@keyframes serial-shine {
  to { background-position: -250% 0; }
}

@media (prefers-reduced-motion: reduce) {
  .serial b { animation: none; }
}

/* ---------- Affiche d'époque ---------- */
.is-poster .face { border-radius: 2.4cqw; }

.poster {
  position: relative;
  height: 100%;
  background:
    repeating-linear-gradient(0deg, rgb(255 255 255 / 0.03) 0 2cqw, transparent 2cqw 4cqw),
    linear-gradient(160deg, #3a332c, #1e1a16);
}

/* Feuille légèrement de travers, bords usés, plis et grain du papier */
.pt-sheet {
  position: absolute;
  inset: 5cqw 5cqw 10cqw;
  overflow: hidden;
  transform: rotate(-1.4deg);
  background: #f1e8d6;
  box-shadow: 0 1.4cqw 3cqw rgb(0 0 0 / 0.6);
  clip-path: polygon(0 1%, 3% 0, 30% 0.6%, 60% 0, 100% 0.8%, 99.4% 30%, 100% 70%, 99% 100%, 70% 99.4%, 40% 100%, 2% 99.3%, 0 70%, 0.6% 40%);
}

.pt-sheet img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center top;
  filter: sepia(0.12) saturate(1.05);
}

.pt-sheet::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(90deg, transparent 49.6%, rgb(0 0 0 / 0.08) 50%, transparent 50.4%),
    linear-gradient(0deg, transparent 49.6%, rgb(0 0 0 / 0.07) 50%, transparent 50.4%),
    radial-gradient(rgb(120 90 40 / 0.18) 0.6px, transparent 0.7px) 0 0 / 3px 3px;
}

/* Titre dans la marge crème du haut de l'affiche */
.pt-title {
  position: absolute;
  inset: 0 0 auto;
  z-index: 1;
  height: 18.5%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  color: #b3122a;
}

.pt-kicker,
.pt-date {
  font-family: 'Josefin Sans', 'Titillium Web', sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  color: #1b2340;
}

.pt-kicker { font-size: 3cqw; letter-spacing: 0.42em; }
.pt-name { margin: 0.6cqw 0; font-family: 'Limelight', Georgia, serif; font-size: 9.6cqw; line-height: 1; }
.pt-date { font-size: 2.8cqw; letter-spacing: 0.28em; }

.pt-date::before,
.pt-date::after {
  content: '';
  display: inline-block;
  width: 6cqw;
  height: 0.35cqw;
  margin: 0 2cqw;
  vertical-align: middle;
  background: #b3122a;
}

.pt-tape {
  position: absolute;
  z-index: 2;
  width: 14cqw;
  height: 4.4cqw;
  background: rgb(240 228 196 / 0.75);
  box-shadow: 0 0.3cqw 0.6cqw rgb(0 0 0 / 0.25);
}

.pt-tape.t1 { top: 3cqw; left: 2cqw; transform: rotate(-35deg); }
.pt-tape.t2 { top: 3cqw; right: 2cqw; transform: rotate(32deg); }
.pt-tape.t3 { bottom: 9.4cqw; left: 2.4cqw; transform: rotate(30deg); }
.pt-tape.t4 { bottom: 9.4cqw; right: 2.4cqw; transform: rotate(-28deg); }

.pt-foot,
.pt-rarity {
  position: absolute;
  bottom: 2cqw;
  font-family: 'Josefin Sans', 'Titillium Web', sans-serif;
  font-size: 2.8cqw;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.pt-foot { left: 6cqw; color: #b9ad97; }
.pt-rarity { right: 6cqw; color: var(--c); filter: brightness(1.3); }

/* Finitions Chrome et Or : cadre métallique et reflet qui balaie la carte */
.finish-1 .frame,
.finish-2 .frame { animation: none; }

.finish-1 .frame {
  background: linear-gradient(135deg, #f4f6f9, #8e97a2 22%, #ffffff 42%, #6f7782 62%, #e3e7ec 82%, #9ea6b0);
}

.finish-2 .frame {
  background: linear-gradient(135deg, #fff0b0, #c58f17 22%, #fff7d6 42%, #9f6c0c 62%, #ffe27a 82%, #b5850f);
}

.sheen {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(105deg, transparent 35%, rgba(255, 255, 255, 0.5) 48%, transparent 60%);
  background-size: 250% 100%;
  mix-blend-mode: overlay;
  animation: sheen 3.2s ease-in-out infinite;
}

.finish-2 .sheen { background-image: linear-gradient(105deg, transparent 35%, rgba(255, 236, 160, 0.65) 48%, transparent 60%); }

@keyframes sheen {
  0% { background-position: 120% 0; }
  60%, 100% { background-position: -120% 0; }
}

.finish-tag {
  font-weight: 900;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #dfe4ea;
}

.finish-2 .finish-tag { color: #ffd65a; }

@media (prefers-reduced-motion: reduce) {
  .sheen { animation: none; }
}

/* Reflet holographique (Épique et plus) */
.holo {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  mix-blend-mode: color-dodge;
  opacity: 0.18;
  background:
    radial-gradient(circle at var(--mx) var(--my), rgba(255, 255, 255, 0.55), transparent 45%),
    linear-gradient(115deg, transparent 20%, rgba(255, 0, 140, 0.55) 36%, rgba(0, 220, 255, 0.55) 50%, rgba(255, 230, 0, 0.55) 64%, transparent 80%);
  background-size: 100% 100%, 250% 250%;
  background-position: center, var(--mx) var(--my);
  transition: opacity 0.3s;
}

.tilt:hover .holo { opacity: 0.6; }

.new,
.count {
  position: absolute;
  top: 12%;
  padding: 0.8cqw 2.6cqw;
  border-radius: 99px;
  font-size: 4.4cqw;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.new { right: 4cqw; background: #e10600; color: #fff; box-shadow: 0 0 12px rgba(225, 6, 0, 0.6); }
.count { right: 4cqw; top: auto; bottom: 20%; background: rgba(0, 0, 0, 0.7); color: #fff; font-family: 'JetBrains Mono', monospace; }

/* Non possédée */
.locked-face {
  height: 100%;
  display: grid;
  place-items: center;
  border-radius: inherit;
  border: 1px dashed rgba(255, 255, 255, 0.14);
  background: repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.025) 0 6px, transparent 6px 14px), #121317;
}

.locked-num {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11cqw;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.22);
}

/* ---------- Verso ---------- */
.back {
  background:
    repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.04) 0 6px, transparent 6px 14px),
    radial-gradient(circle at 50% 40%, #2a0a0d, #0b0c0f 70%);
  border: 3cqw solid #1a1c21;
}

.back-body {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2cqw;
}

.back-logo {
  font-size: 15cqw;
  font-weight: 900;
  letter-spacing: -0.02em;
  color: #fff;
}

.back-logo span { color: #e10600; }

.back-sub {
  font-size: 4.4cqw;
  font-weight: 700;
  letter-spacing: 0.3em;
  color: rgba(255, 255, 255, 0.45);
}

/* Carte d'événement : dos illustré, le logo gravé dans le médaillon doré */
.is-event .back {
  border: none;
  background: var(--ev-back) center / cover;
}

.is-event .back-body { gap: 0.5cqw; }

.is-event .back-logo,
.is-event .back-sub {
  color: #6b4708;
  text-shadow: 0 0.35cqw 0.2cqw rgb(255 243 196 / 0.85), 0 -0.2cqw 0.2cqw rgb(60 36 0 / 0.5);
}

.is-event .back-logo { font-size: 12.5cqw; line-height: 1.1; }
.is-event .back-logo span { color: #a30d1f; }
.is-event .back-sub { font-size: 3.3cqw; line-height: 1.3; letter-spacing: 0.24em; }

/* Événement sans cadre : illustration à bord perdu, vœux calligraphiés et rareté cerclée d'or */
.is-bare .event img { top: 0; left: 0; width: 100%; height: 100%; }
.is-bare .event::before { background: linear-gradient(0deg, rgb(12 8 40 / 0.8), transparent 34%); }
.is-bare .event::after { display: none; }

.ev-wish {
  position: absolute;
  inset: auto 0 9cqw;
  z-index: 3;
  text-align: center;
  white-space: nowrap;
  font-family: 'Great Vibes', cursive;
  font-size: 18cqw;
  line-height: 1.35;
  background: linear-gradient(170deg, #fffbe8 10%, #ffdf86 45%, #d9a02c 80%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 0.4cqw 0.2cqw #3d2400) drop-shadow(0 0 2.4cqw rgb(10 6 35 / 0.95)) drop-shadow(0 0 4cqw rgb(10 6 35 / 0.7));
}

/* « Happy New Year » */
.ev-wish.long { bottom: 11.5cqw; font-size: 12.4cqw; }

.is-bare .ev-rarity {
  bottom: 4cqw;
  border: 0.35cqw solid #f0cf7a;
  color: #ffe9a0;
  background: rgb(12 8 40 / 0.65);
  box-shadow: none;
}
/* Reflet holographique atténué, pour garder les couleurs de l'illustration */
.is-bare .holo { opacity: 0.05; }
.is-bare.tilt:hover .holo { opacity: 0.35; }

/* Dos : le logo doré dans le cercle bleu nuit, cerclé d'or */
.is-bare .back-body { position: relative; }

.is-bare .back-body::before {
  content: '';
  position: absolute;
  top: 50%;
  left: 49.6%;
  width: 55.5cqw;
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border: 1.1cqw solid #e0b450;
  border-radius: 50%;
  box-shadow: 0 0 3cqw rgb(255 214 90 / 0.5), inset 0 0 3cqw rgb(255 214 90 / 0.25);
}

.is-bare .back-logo,
.is-bare .back-sub { color: #f0cf7a; text-shadow: none; }
.is-bare .back-logo span { color: #ff4a5a; }
</style>
