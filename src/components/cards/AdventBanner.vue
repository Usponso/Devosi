<template>
  <router-link v-if="advent" to="/avent" class="xmas" :class="{ opened: done }">
    <svg class="tree" viewBox="0 0 64 80" aria-hidden="true">
      <rect x="28" y="66" width="8" height="10" fill="#6b4226" />
      <path d="M32 8 46 28H18z" fill="#2f9e5f" />
      <path d="M32 20 52 48H12z" fill="#268a51" />
      <path d="M32 36 58 68H6z" fill="#1d7443" />
      <path d="m32 1 2.1 4.6 5 .6-3.7 3.4 1 5L32 12.1l-4.4 2.5 1-5-3.7-3.4 5-.6z" fill="#ffd65a" />
      <circle v-for="(b, i) in BULBS" :key="i" class="bulb" :cx="b[0]" :cy="b[1]" r="2.2" :fill="b[2]" :style="{ animationDelay: `${i * 0.25}s` }" />
    </svg>
    <span class="text">
      <span class="eyebrow">{{ $t('christmas.calendar') }}</span>
      <strong class="title">{{ state === 'toOpen' ? $t('christmas.toOpen', col.adventReady) : $t(`christmas.${state}`) }}</strong>
      <span class="muted sub">{{ done ? $t(`christmas.${state}Sub`) : $t('christmas.bannerSub') }}</span>
    </span>
    <span class="btn cta" :class="{ 'btn-ghost': done }">{{ done ? $t('christmas.see') : $t('christmas.open') }}</span>
  </router-link>
</template>

<script setup>
import { computed } from 'vue'
import { useCollectionStore } from '@/stores/collectionStore'
import { useChristmas } from '@/composables/useChristmas'

/** Bandeau du calendrier de l'avent (accueil et page Packs), visible aussi sans session */
const BULBS = [[32, 24, '#ff5a5a'], [26, 38, '#ffd65a'], [39, 42, '#5ad1ff'], [22, 56, '#ff5a5a'], [34, 58, '#ffd65a'], [46, 62, '#ff4fd8']]

const col = useCollectionStore()
const { advent } = useChristmas()
const state = computed(() => {
  if (!col.status?.advent) return 'invite'
  if (col.adventReady) return 'toOpen'
  return col.status.advent.day >= 25 ? 'finished' : 'upToDate'
})
/** Plus rien à ouvrir pour le moment */
const done = computed(() => ['upToDate', 'finished'].includes(state.value))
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
  transition: border-color 0.25s var(--ease);
}

.xmas.opened { border-color: var(--line); }
.xmas:hover { border-color: #e8c15a; }
.tree { flex: none; width: 64px; height: 80px; }
.bulb { animation: blink 1.5s ease-in-out infinite alternate; }

.text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.title { font-size: 18px; font-weight: 900; line-height: 1.2; }
.sub { font-size: 13px; }
.cta { flex: none; }

@keyframes blink { to { opacity: 0.3; } }

@media (max-width: 560px) {
  .xmas { gap: 14px; padding: 14px 16px; }
  .tree { width: 48px; height: 60px; }
  .cta { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .bulb { animation: none; }
}
</style>
