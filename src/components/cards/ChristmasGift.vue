<template>
  <component
    :is="link ? 'router-link' : 'section'"
    v-if="gift || daysLeft > 0"
    :to="link ? '/packs' : undefined"
    class="xmas"
    :class="{ opened: gift?.opened }"
  >
    <svg class="tree" viewBox="0 0 64 80" aria-hidden="true">
      <rect x="28" y="66" width="8" height="10" fill="#6b4226" />
      <path d="M32 8 46 28H18z" fill="#2f9e5f" />
      <path d="M32 20 52 48H12z" fill="#268a51" />
      <path d="M32 36 58 68H6z" fill="#1d7443" />
      <path d="m32 1 2.1 4.6 5 .6-3.7 3.4 1 5L32 12.1l-4.4 2.5 1-5-3.7-3.4 5-.6z" fill="#ffd65a" />
      <circle v-for="(b, i) in BULBS" :key="i" class="bulb" :cx="b[0]" :cy="b[1]" r="2.2" :fill="b[2]" :style="{ animationDelay: `${i * 0.25}s` }" />
    </svg>

    <div class="text">
      <span class="eyebrow">{{ $t('christmas.eyebrow') }}</span>
      <!-- Avant le 24 : l'annonce, sans dévoiler le contenu -->
      <template v-if="!gift">
        <strong class="title">{{ $t('christmas.soon') }}</strong>
        <span class="muted sub">{{ $t('christmas.soonSub') }}</span>
      </template>
      <strong v-if="gift" class="title">{{ gift.opened ? $t(`christmas.opened${gift.day}`) : $t('christmas.ready') }}</strong>
      <span v-if="gift" class="muted sub">{{ gift.opened ? $t(`christmas.openedSub${gift.day}`) : $t(`christmas.sub${gift.day}`) }}</span>
      <span v-if="won" class="won">
        <span v-if="won.special" class="chip-won"><Icon name="star" :size="14" /> {{ $t('christmas.special', won.special) }}</span>
        <span class="chip-won"><Icon name="package" :size="14" /> {{ $t('christmas.packs', won.packs) }}</span>
      </span>
      <span v-if="error" class="error sub">{{ error }}</span>
    </div>

    <span v-if="!gift" class="days mono">{{ $t('christmas.days', { n: daysLeft }) }}</span>
    <F1Card v-else-if="won?.card" :card="won.card" :is-new="won.card.isNew" class="won-card" />
    <template v-else-if="!gift.opened">
      <span v-if="link" class="btn cta">{{ $t('christmas.go') }}</span>
      <button v-else class="btn cta" :disabled="busy" @click="open"><Icon name="gift" :size="16" /> {{ $t('christmas.open') }}</button>
    </template>
  </component>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import Icon from '@/components/Icon.vue'
import F1Card from './F1Card.vue'
import { useCollectionStore } from '@/stores/collectionStore'
import { useChristmas } from '@/composables/useChristmas'
import { economyMessage } from '@/utils/cards'

/**
 * Annonce des cadeaux de Noël, puis cadeau du moment (24 au 26 décembre, dates fixées par le
 * serveur) : à déballer sur la page Packs, ou simple lien vers elle depuis l'accueil (`link`)
 */
defineProps({ link: { type: Boolean, default: false } })

const BULBS = [[32, 24, '#ff5a5a'], [26, 38, '#ffd65a'], [39, 42, '#5ad1ff'], [22, 56, '#ff5a5a'], [34, 58, '#ffd65a'], [46, 62, '#ff4fd8']]

const col = useCollectionStore()
const { today, daysLeft } = useChristmas()
const gift = computed(() => col.status?.christmas ?? null)
// Changement de jour avec l'onglet ouvert : le cadeau du nouveau jour remplace l'ancien
watch(today, () => {
  won.value = null
  if (col.status) col.refreshStatus().catch(() => {})
})
const won = ref(null)
const busy = ref(false)
const error = ref('')

async function open() {
  busy.value = true
  error.value = ''
  try {
    won.value = await col.claimChristmasGift()
  } catch (err) {
    error.value = economyMessage(err)
    // Minuit passé ou cadeau déballé sur un autre appareil : on relit l'état
    col.refreshStatus().catch(() => {})
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.xmas {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-bottom: 24px;
  padding: 16px 20px;
  border-radius: var(--radius);
  border: 1px solid rgb(232 193 90 / 0.45);
  background:
    radial-gradient(90% 160% at 0% 50%, rgb(47 158 95 / 0.28), transparent 60%),
    radial-gradient(90% 160% at 100% 50%, rgb(179 18 42 / 0.28), transparent 60%),
    var(--surface);
  color: inherit;
  text-decoration: none;
}

.xmas.opened { border-color: var(--line); }
.tree { flex: none; width: 64px; height: 80px; }
.bulb { animation: blink 1.5s ease-in-out infinite alternate; }

.text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.title { font-size: 18px; font-weight: 900; line-height: 1.2; }
.sub { font-size: 13px; }
.error { color: var(--danger); }
.cta { flex: none; }
.days { flex: none; font-size: 26px; font-weight: 700; color: #e8c15a; }
.won { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }

.chip-won {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 99px;
  font-size: 13px;
  font-weight: 700;
  color: #2a1c00;
  background: #e8c15a;
}

.won-card { flex: none; width: 170px; animation: unwrap 0.7s var(--ease) both; }

@keyframes blink { to { opacity: 0.3; } }
@keyframes unwrap { from { opacity: 0; transform: translateY(30px) scale(0.6) rotate(-8deg); } }

@media (max-width: 560px) {
  .xmas { flex-wrap: wrap; gap: 14px; padding: 14px 16px; }
  .tree { width: 48px; height: 60px; }
  .text { flex-basis: 50%; }
  .days { font-size: 20px; }
  .cta { width: 100%; justify-content: center; }
  .won-card { margin: 0 auto; }
}

@media (prefers-reduced-motion: reduce) {
  .bulb, .won-card { animation: none; }
}
</style>
