<template>
  <router-link v-if="visible" v-reveal to="/pronostics/ecurie" class="fantasy-widget" :class="{ done: state === 'aligned', ready: state === 'reward' }">
    <span class="fw-icon" aria-hidden="true"><Icon :name="state === 'reward' ? 'gift' : 'cards'" :size="22" /></span>
    <span class="fw-text">
      <span class="eyebrow">{{ $t('predictions.fantasy') }}<template v-if="gpName"> · {{ gpName }}</template></span>
      <strong class="fw-title">{{ $t(`fantasyWidget.${state}.title`) }}</strong>
      <span class="muted fw-sub">{{ $t(`fantasyWidget.${state}.sub`, { time: closesIn }) }}</span>
    </span>
    <span class="btn fw-cta" :class="{ 'btn-ghost': state === 'aligned' || state === 'closed' }">{{ $t(`fantasyWidget.${state}.cta`) }}</span>
  </router-link>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { t } from '@/i18n'
import Icon from '@/components/Icon.vue'
import { useCollectionStore } from '@/stores/collectionStore'
import { useF1Store } from '@/stores/f1Store'
import { toDate } from '@/utils/race'
import { gpLabel } from '@/utils/cards'
import { gpNameFr } from '../../../scripts/catalog/gp-names.mjs'
import { useI18n } from 'vue-i18n'

/*
 * Invitation à l'Écurie du week-end (accueil et page Pronostics) : aligner ses cartes avant les
 * qualifs, voir qu'elle est alignée, ou récupérer sa récompense. Les visiteurs sans session voient
 * l'invitation sans qu'aucune session ne soit créée.
 */
const col = useCollectionStore()
const store = useF1Store()
const { locale } = useI18n()

const next = computed(() => col.fantasy?.next ?? null)
const f1Race = computed(() => (store.isCurrentSeason ? store.nextRace : null))
const closesAt = computed(() => {
  if (next.value) return new Date(next.value.quali_at).getTime() - (col.clockOffset ?? 0)
  const q = f1Race.value?.qualifying
  return q ? (toDate(q.date, q.time)?.getTime() ?? null) : null
})
const gpName = computed(() => {
  if (next.value) return gpLabel(next.value.name)
  const name = f1Race.value?.name
  return name ? (locale.value === 'fr' ? gpNameFr(name) : name) : ''
})

const now = ref(Date.now())
let timer = null
const open = computed(() => closesAt.value > now.value)
const closesIn = computed(() => {
  const min = Math.max(0, Math.ceil((closesAt.value - now.value) / 60000))
  const d = Math.floor(min / 1440)
  const h = Math.floor((min % 1440) / 60)
  return d ? t('packs.daysHours', { d, h }) : `${h} h ${String(min % 60).padStart(2, '0')}`
})

const state = computed(() => {
  if (col.fantasyReady > 0) return 'reward'
  if (!open.value) return 'closed'
  return next.value?.mine ? 'aligned' : 'invite'
})
const visible = computed(() => col.fantasyReady > 0 || Boolean(closesAt.value))

onMounted(async () => {
  timer = setInterval(() => (now.value = Date.now()), 30000)
  if (!col.configured || col.fantasy) return
  try {
    // Seulement avec une session existante : my_fantasy en créerait une sinon
    if (await col.peekStatus()) await col.loadFantasy()
  } catch {
    // invitation générique
  }
})
onUnmounted(() => clearInterval(timer))
</script>

<style scoped>
.fantasy-widget {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-bottom: 24px;
  padding: 16px 20px;
  border-radius: var(--radius);
  border: 1px solid var(--line);
  background:
    radial-gradient(120% 160% at 0% 50%, rgb(232 193 90 / 0.14), transparent 60%),
    var(--surface);
  color: inherit;
  text-decoration: none;
  transition: border-color 0.25s var(--ease);
}

.fantasy-widget:hover { border-color: rgb(232 193 90 / 0.5); }
.fantasy-widget.ready { border-color: rgb(232 193 90 / 0.55); }
.fantasy-widget.done { background: radial-gradient(120% 160% at 0% 50%, rgb(62 207 142 / 0.1), transparent 60%), var(--surface); }

.fw-icon {
  flex: none;
  width: 52px;
  height: 52px;
  display: grid;
  place-items: center;
  border-radius: 14px;
  color: #e8c15a;
  background: rgb(232 193 90 / 0.14);
}

.done .fw-icon { color: #3ecf8e; background: rgb(62 207 142 / 0.14); }

.fw-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.fw-title { font-size: 18px; font-weight: 900; line-height: 1.2; }
.fw-sub { font-size: 13px; }
.fw-cta { flex: none; }

@media (max-width: 560px) {
  .fantasy-widget { gap: 14px; padding: 14px 16px; }
  .fw-icon { width: 42px; height: 42px; }
  .fw-cta { display: none; }
}
</style>
