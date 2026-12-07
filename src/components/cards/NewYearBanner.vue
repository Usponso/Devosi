<template>
  <component :is="link ? 'router-link' : 'section'" v-if="countdown || theme === 'newyear'" :to="link ? '/packs' : undefined" class="ny">
    <svg class="clock" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="29" fill="#14120c" stroke="#e8c15a" stroke-width="3" />
      <path v-for="i in 12" :key="i" d="M32 7v5" stroke="#e8c15a" stroke-width="2" :transform="`rotate(${i * 30} 32 32)`" />
      <path d="M32 32V18" stroke="#fff3c4" stroke-width="3.5" stroke-linecap="round" :transform="`rotate(${-countdown / 120} 32 32)`" />
      <path d="M32 32V12" stroke="#fff3c4" stroke-width="2" stroke-linecap="round" :transform="`rotate(${-countdown / 10} 32 32)`" />
      <circle cx="32" cy="32" r="2.5" fill="#e8c15a" />
    </svg>

    <div class="text">
      <span class="eyebrow">{{ $t('newYear.eyebrow') }}</span>
      <strong class="title">{{ $t(`newYear.${state}.title`) }}</strong>
      <span class="muted sub">{{ $t(`newYear.${state}.sub`) }}</span>
      <span v-if="error" class="error sub">{{ error }}</span>
    </div>

    <span v-if="countdown" class="time mono" role="timer">{{ timeLeft }}</span>
    <span v-else-if="link && state !== 'opened'" class="btn cta">{{ $t('newYear.see') }}</span>
    <button v-else-if="state === 'ready'" class="btn cta" :disabled="busy" @click="open"><Icon name="gift" :size="16" /> {{ $t('newYear.open') }}</button>
  </component>

  <Teleport to="body">
    <transition name="fade">
      <GiftReveal v-if="won" :title="$t('newYear.ready.title')" :card="won.card" :text="giftText(won)" @close="won = null" />
    </transition>
  </Teleport>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import Icon from '@/components/Icon.vue'
import GiftReveal from './GiftReveal.vue'
import { useHolidays } from '@/composables/useHolidays'
import { useCollectionStore } from '@/stores/collectionStore'
import { economyMessage, giftText } from '@/utils/cards'

/**
 * Nouvel An : compte à rebours le soir du 31 décembre, puis cadeau à ouvrir sur la page Packs
 * (simple lien depuis l'accueil, `link`)
 */
defineProps({ link: { type: Boolean, default: false } })

const col = useCollectionStore()
const { theme, countdown } = useHolidays()

const state = computed(() => {
  if (countdown.value) return 'countdown'
  return col.status?.new_year?.opened ? 'opened' : 'ready'
})
const timeLeft = computed(() => {
  const s = countdown.value
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':')
})

// Minuit : le cadeau devient ouvrable
watch(theme, () => col.status && col.refreshStatus().catch(() => {}))

const won = ref(null)
const busy = ref(false)
const error = ref('')

async function open() {
  busy.value = true
  error.value = ''
  try {
    won.value = await col.claimNewYearGift()
  } catch (err) {
    error.value = economyMessage(err)
    // Cadeau ouvert sur un autre appareil, ou événement terminé : on relit l'état
    col.refreshStatus().catch(() => {})
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.ny {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-bottom: 24px;
  padding: 16px 20px;
  border-radius: var(--radius);
  border: 1px solid rgb(232 193 90 / 0.55);
  background:
    radial-gradient(60% 180% at 0% 50%, rgb(232 193 90 / 0.22), transparent 65%),
    radial-gradient(50% 160% at 100% 0%, rgb(255 243 196 / 0.14), transparent 60%),
    #0d0c0a;
  color: inherit;
  text-decoration: none;
}

.clock { flex: none; width: 64px; height: 64px; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.title { font-size: 18px; font-weight: 900; line-height: 1.2; }
.sub { font-size: 13px; }
.error { color: var(--danger); }
.cta { flex: none; }
.time { flex: none; font-size: 30px; font-weight: 700; color: #ffd65a; text-shadow: 0 0 18px rgb(255 214 90 / 0.5); }

@media (max-width: 560px) {
  .ny { flex-wrap: wrap; gap: 14px; padding: 14px 16px; }
  .clock { width: 48px; height: 48px; }
  .text { flex-basis: 60%; }
  .time, .cta { width: 100%; justify-content: center; text-align: center; }
}
</style>
