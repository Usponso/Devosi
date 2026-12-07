<template>
  <div class="page advent-page">
    <header class="container page-head">
      <div class="eyebrow">{{ $t('christmas.eyebrow') }}</div>
      <h1 class="title-lg">{{ $t('christmas.calendar') }}</h1>
      <p class="dim">{{ $t('christmas.intro') }}</p>
    </header>

    <div class="container">
      <p v-if="!col.configured" class="card empty">{{ $t('common.notConfigured') }}</p>
      <p v-else-if="col.error && !col.status" class="card empty">
        {{ $t('packs.loadError') }} <button class="link-arrow" @click="col.init()">{{ $t('common.retry') }}</button>
      </p>
      <p v-else-if="!col.ready" class="card empty muted">{{ $t('common.loading') }}</p>
      <p v-else-if="!advent" class="card empty">{{ $t('christmas.over') }}</p>

      <template v-else>
        <div class="status" role="status">
          <span v-if="message" :class="{ error: messageError }">{{ message }}</span>
          <span v-else-if="col.adventReady" class="gold">{{ $t('christmas.toOpen', col.adventReady) }}</span>
          <span v-else class="muted">{{ advent.day >= 25 ? $t('christmas.finishedSub') : $t('christmas.upToDateSub') }}</span>
          <router-link v-if="wonPacks" to="/packs" class="link-arrow">{{ $t('christmas.goPacks') }}</router-link>
        </div>

        <div class="calendar">
          <svg class="scene" viewBox="0 0 500 500" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <path d="M0 330 90 210l70 80 90-130 100 140 60-70 90 100v170H0z" fill="#1c3560" />
            <path d="M0 420q120-60 250-20t250-10v110H0z" fill="#dcecff" opacity="0.25" />
          </svg>
          <button
            v-for="d in 25"
            :key="d"
            class="door"
            :class="[`c${d % 4}`, { open: opened.has(d), ready: d <= advent.day && !opened.has(d), big: d === 25 }]"
            :aria-label="doorLabel(d)"
            @click="open(d)"
          >
            <span class="inside">
              <template v-if="opened.has(d)">
                <img v-if="cardOf(d)?.photo" :src="cardOf(d).photo.url" alt="" class="in-card" />
                <span v-else-if="opened.get(d).card" class="in-line"><Icon name="cards" :size="20" /></span>
                <template v-else>
                  <span v-if="opened.get(d).coins" class="in-line"><Icon name="coin" :size="18" /><b class="mono">{{ opened.get(d).coins }}</b></span>
                  <span v-if="opened.get(d).packs" class="in-line"><Icon name="package" :size="18" /><b class="mono">×{{ opened.get(d).packs }}</b></span>
                  <span v-if="opened.get(d).special" class="in-line special"><Icon name="star" :size="18" /><b class="mono">×{{ opened.get(d).special }}</b></span>
                </template>
              </template>
            </span>
            <span class="leaf"><b>{{ d }}</b></span>
          </button>
        </div>
      </template>
    </div>

    <!-- Case avec une carte : à retourner -->
    <transition name="fade">
      <div v-if="reveal" class="door-reveal" role="dialog" aria-modal="true" :aria-label="$t('christmas.door', { n: reveal.day })" @click.self="closeReveal">
        <div class="reveal-box">
          <div class="eyebrow">{{ $t('christmas.door', { n: reveal.day }) }}</div>
          <button class="reveal-card" :aria-label="reveal.flipped ? reveal.card.name : $t('atelier.flip')" @click="reveal.flipped = true">
            <F1Card :card="reveal.card" thick :zoomable="false" :face-down="!reveal.flipped" :is-new="reveal.flipped && reveal.card.isNew" />
          </button>
          <p class="muted">{{ reveal.flipped ? giftText(reveal) || (reveal.card.isNew ? $t('atelier.newCard') : $t('atelier.duplicate')) : $t('packs.tapFlip') }}</p>
          <button v-if="reveal.flipped" class="btn" @click="closeReveal">{{ $t('packs.continue') }}</button>
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from '@/components/Icon.vue'
import F1Card from '@/components/cards/F1Card.vue'
import { useCardViewer } from '@/composables/useCardViewer'
import { useChristmas } from '@/composables/useChristmas'
import { useCollectionStore } from '@/stores/collectionStore'
import { economyMessage, formatCoins } from '@/utils/cards'

/** Calendrier de l'avent : le serveur fixe le jour et n'envoie que le contenu des cases ouvertes */
const col = useCollectionStore()
const viewer = useCardViewer()
const { t } = useI18n()
const { today } = useChristmas()

const advent = computed(() => col.status?.advent ?? null)
const opened = computed(() => new Map((advent.value?.doors ?? []).map((d) => [d.day, d])))
const cardOf = (d) => col.byId.get(opened.value.get(d)?.card)

const busy = ref(false)
const message = ref('')
const messageError = ref(false)
const wonPacks = ref(false)
const reveal = ref(null)

/** « +3 packs · +1 pack spécial » (la carte est montrée à part) */
const giftText = (g) =>
  [
    g.coins && t('common.coins', { n: formatCoins(g.coins) }, g.coins),
    g.packs && t('christmas.packs', g.packs),
    g.special && t('christmas.special', g.special),
  ]
    .filter(Boolean)
    .map((s) => `+${s}`)
    .join(' · ')

function doorLabel(d) {
  if (opened.value.has(d)) return t('christmas.door', { n: d })
  return t(d <= advent.value.day ? 'christmas.doorOpen' : 'christmas.doorLocked', { n: d })
}

async function open(d) {
  // Case déjà ouverte : sa carte en grand
  if (opened.value.has(d)) {
    if (cardOf(d)) viewer.open(cardOf(d))
    return
  }
  if (busy.value) return
  messageError.value = false
  if (d > advent.value.day) {
    message.value = t('christmas.tooEarly', { n: d })
    return
  }
  busy.value = true
  try {
    const gift = await col.openAdventDoor(d)
    if (gift.packs || gift.special) wonPacks.value = true
    message.value = gift.card ? '' : `${t('christmas.won', { n: d })} ${giftText(gift)}`
    if (gift.card) reveal.value = { ...gift, flipped: false }
  } catch (err) {
    messageError.value = true
    message.value = economyMessage(err)
    // Case ouverte sur un autre appareil, ou calendrier terminé : on relit l'état
    col.refreshStatus().catch(() => {})
  } finally {
    busy.value = false
  }
}

function closeReveal() {
  if (reveal.value?.flipped) reveal.value = null
}

// Minuit passé avec la page ouverte : la nouvelle case devient ouvrable
watch(today, () => col.status && col.refreshStatus().catch(() => {}))

onMounted(() => {
  if (!col.ready) col.init()
  else col.refreshStatus().catch(() => {})
})
</script>

<style scoped>
.page-head { padding-top: 40px; margin-bottom: 20px; }
.empty { padding: 32px; text-align: center; }

.status {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 14px;
  min-height: 24px;
  margin-bottom: 14px;
  font-weight: 700;
  text-align: center;
}

.gold { color: #e8c15a; }
.error { color: var(--danger); }

.calendar {
  position: relative;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: clamp(6px, 1.6vw, 14px);
  max-width: 720px;
  margin: 0 auto 40px;
  padding: clamp(10px, 2.4vw, 22px);
  overflow: hidden;
  border-radius: 20px;
  border: 2px solid #e8c15a;
  background: linear-gradient(180deg, #0a1433, #17305c 70%, #2a4a7a);
  box-shadow: 0 0 40px rgb(232 193 90 / 0.15);
}

.scene { position: absolute; inset: 0; width: 100%; height: 100%; }

.door {
  --d: #b3122a;
  position: relative;
  aspect-ratio: 1;
  padding: 0;
  border: 0;
  border-radius: 10px;
  color: #fff;
  background: none;
  perspective: 500px;
  cursor: pointer;
}

.door.c1 { --d: #1d7443; }
.door.c2 { --d: #c8962c; }
.door.c3 { --d: #27508f; }
.door.big { --d: #d4af37; }

.inside,
.leaf {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: inherit;
}

.inside {
  flex-direction: column;
  gap: 2px;
  overflow: hidden;
  background: radial-gradient(circle, #33270f, #120d05);
  box-shadow: inset 0 0 12px rgb(0 0 0 / 0.8);
}

.in-line { display: inline-flex; align-items: center; gap: 4px; font-size: clamp(11px, 2.6vw, 17px); color: #e8c15a; }
.in-line.special { color: #c98bff; }
.in-card { width: 100%; height: 100%; object-fit: cover; object-position: center 25%; }

.leaf {
  transform-origin: left;
  backface-visibility: hidden;
  border: 2px solid rgb(255 255 255 / 0.22);
  background:
    radial-gradient(circle at 20% 22%, rgb(255 255 255 / 0.3) 0 2px, transparent 3px),
    radial-gradient(circle at 78% 30%, rgb(255 255 255 / 0.22) 0 1.5px, transparent 2.5px),
    radial-gradient(circle at 28% 80%, rgb(255 255 255 / 0.22) 0 1.5px, transparent 2.5px),
    radial-gradient(circle at 80% 78%, rgb(255 255 255 / 0.3) 0 2px, transparent 3px),
    linear-gradient(150deg, var(--d), color-mix(in srgb, var(--d) 60%, #000));
  transition: transform 0.8s var(--ease), filter 0.3s;
}

.leaf b { font-size: clamp(20px, 6vw, 38px); font-weight: 900; font-style: italic; text-shadow: 0 2px 6px rgb(0 0 0 / 0.5); }
.door:not(.open, .ready) .leaf { filter: brightness(0.55) saturate(0.7); }
.door.ready .leaf { border-color: #ffe9a0; animation: ready 1.4s ease-in-out infinite alternate; }
.door.ready:hover .leaf { transform: rotateY(-22deg); }
.door.open .leaf { transform: rotateY(-115deg); pointer-events: none; }

@keyframes ready { to { box-shadow: 0 0 18px rgb(255 233 160 / 0.75); } }

.door-reveal {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgb(5 8 18 / 0.9);
}

.reveal-box { display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center; }
.reveal-card { width: min(270px, 70vw); padding: 0; border: 0; background: none; cursor: pointer; animation: pop 0.6s var(--ease) both; }

@keyframes pop { from { opacity: 0; transform: scale(0.5) translateY(40px); } }

@media (prefers-reduced-motion: reduce) {
  .door.ready .leaf, .reveal-card { animation: none; }
  .leaf { transition: none; }
}
</style>
