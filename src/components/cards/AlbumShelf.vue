<template>
  <div class="shelf">
    <!-- Objectif Master set : les albums les plus proches de leur prochain palier -->
    <section v-if="goals.length" class="shelf-section master">
      <div class="master-head">
        <h2 class="eyebrow section-title">{{ $t('album.goal') }}</h2>
        <button v-if="allGoals.length > GOALS" class="link-arrow" @click="showAllGoals = !showAllGoals">
          {{ showAllGoals ? $t('album.seeLess') : $t('album.seeAll', { n: allGoals.length }) }}
        </button>
      </div>
      <p class="muted small master-intro">
        {{ $t('album.goalIntro') }}
      </p>
      <div class="goals">
        <router-link v-for="g in goals" :key="g.album.id" :to="`/collection/album/${g.album.id}`" class="goal" :class="[g.cls, { locked: g.locked }]">
          <span class="goal-top">
            <span class="goal-title">{{ g.album.title }}</span>
            <span class="goal-tier">{{ g.label }}</span>
          </span>
          <span class="cover-progress tier" :class="g.cls">
            <span class="meter"><span :style="{ width: `${(g.count / g.total) * 100}%` }"></span></span>
            <span class="mono small">{{ g.count }}/{{ g.total }}</span>
          </span>
          <span class="muted small">
            <template v-if="g.locked"><Icon name="lock" :size="12" /> {{ $t('album.completeFirst') }}</template>
            <template v-else-if="g.count === g.total"><span class="gold"><Icon name="coin" :size="12" /> {{ $t('album.tierToClaim', { reward: rewardText(g) }) }}</span></template>
            <template v-else>{{ $t('album.toUpgrade', { n: g.total - g.count, reward: rewardText(g) }, g.total - g.count) }}</template>
          </span>
        </router-link>
      </div>
    </section>

    <section v-for="section in sections" :key="section.title" class="shelf-section">
      <h2 class="eyebrow section-title">{{ section.title }}</h2>
      <div class="covers">
        <router-link
          v-for="album in section.albums"
          :key="album.id"
          :to="`/collection/album/${album.id}`"
          class="cover"
          :class="{ complete: album.stats.complete, claimed: album.stats.claimed, 'tier-chrome': tierOf(album) === 1, 'tier-gold': tierOf(album) === 2 }"
        >
          <span v-if="tierOf(album) === 2" class="ribbon gold">{{ $t('player.masterSet') }}</span>
          <span v-else-if="tierOf(album) === 1" class="ribbon chrome">{{ $t('album.setChrome') }}</span>
          <span class="cover-art" :style="{ '--tc': coverCard(album)?.color ?? 'var(--accent)' }">
            <img v-if="coverCard(album)?.photo" :src="coverCard(album).photo.url" alt="" loading="lazy" />
            <span class="cover-band">
              <span class="cover-count mono">{{ $t('collection.count', album.stats.total) }}</span>
            </span>
          </span>
          <span class="cover-body">
            <span class="cover-title">{{ album.title }}</span>
            <span class="muted cover-sub">{{ album.subtitle }}</span>
            <span class="cover-progress">
              <span class="meter"><span :style="{ width: `${(album.stats.owned / album.stats.total) * 100}%` }"></span></span>
              <span class="mono small">{{ album.stats.owned }}/{{ album.stats.total }}</span>
            </span>
            <!-- Master set : paliers Chrome et Or, une fois l'album complété -->
            <template v-if="album.stats.claimed && album.stats.master">
              <span class="cover-progress tier chrome">
                <span class="tier-lbl">{{ $t('finish.1') }}</span>
                <span class="meter"><span :style="{ width: `${(album.stats.master.chrome / album.stats.total) * 100}%` }"></span></span>
                <span class="mono small">{{ album.stats.master.chrome }}/{{ album.stats.total }}</span>
              </span>
              <span class="cover-progress tier gold">
                <span class="tier-lbl">{{ $t('finish.2') }}</span>
                <span class="meter"><span :style="{ width: `${(album.stats.master.gold / album.stats.total) * 100}%` }"></span></span>
                <span class="mono small">{{ album.stats.master.gold }}/{{ album.stats.total }}</span>
              </span>
            </template>
            <span v-if="tierReady(album)" class="cover-reward small ready"><Icon name="coin" :size="14" /> {{ $t('album.tierReady', { tier: $t(`finish.${tierReady(album)}`) }) }}</span>
            <span v-else class="cover-reward small" :class="{ ready: album.stats.complete && !album.stats.claimed }">
              <template v-if="album.stats.claimed"><Icon name="check" :size="14" /> {{ $t('album.completed') }}</template>
              <template v-else-if="album.stats.complete"><Icon name="coin" :size="14" /> {{ $t('album.coinsToClaim', { n: formatCoins(album.reward) }) }}</template>
              <template v-else><Icon name="coin" :size="14" /> {{ $t('common.coins', { n: formatCoins(album.reward) }, album.reward) }}</template>
            </span>
          </span>
        </router-link>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from '@/components/Icon.vue'
import { useCollectionStore } from '@/stores/collectionStore'
import { formatCoins } from '@/utils/cards'

const col = useCollectionStore()
const { t } = useI18n()

const sections = computed(() => {
  const out = []
  for (const album of col.albums) {
    const stats = col.albumStats.get(album.id)
    let section = out.find((s) => s.title === album.section)
    if (!section) out.push((section = { title: album.section, albums: [] }))
    section.albums.push({ ...album, stats })
  }
  return out
})

const coverCard = (album) => col.byId.get(album.cover)

/** « 2 250 Pièces + 1 pack spécial » */
const rewardText = (g) => t('album.rewardLabel', { coins: formatCoins(g.reward), packs: t('album.specialPacks', g.packs) })

// Objectif Master set : pour chaque album avec finitions et pas encore en Or, son prochain
// palier (complétion, Chrome ou Or) ; ceux qui se terminent bientôt d'abord, quel que soit le palier
const GOALS = 4
const showAllGoals = ref(false)
const allGoals = computed(() =>
  col.albums
    .map((album) => {
      const stats = col.albumStats.get(album.id)
      const m = stats?.master
      if (!m || m.tier >= 2) return null
      const tier = m.tier >= 1 ? 2 : 1
      const locked = !stats.claimed
      return {
        album,
        locked,
        cls: tier === 2 ? 'gold' : 'chrome',
        label: tier === 2 ? t('album.masterGold') : t('album.setChrome'),
        // Album pas encore complété : on montre sa complétion
        count: locked ? stats.owned : tier === 2 ? m.gold : m.chrome,
        total: stats.total,
        reward: col.tierReward(album.id, tier).coins,
        packs: tier === 2 ? 3 : 1,
      }
    })
    .filter(Boolean)
    // Moins de cartes restantes d'abord, puis le plus avancé en proportion
    .sort((a, b) => a.total - a.count - (b.total - b.count) || b.count / b.total - a.count / a.total),
)
const goals = computed(() => (showAllGoals.value ? allGoals.value : allGoals.value.slice(0, GOALS)))
/** Palier Master set récupéré (0, 1 Chrome, 2 Or) */
const tierOf = (album) => album.stats.master?.tier ?? 0
/** Palier atteint mais pas encore récupéré (1 ou 2), sinon 0 */
function tierReady(album) {
  const m = album.stats.master
  if (!album.stats.claimed || !m) return 0
  if (m.tier < 1 && m.chrome === album.stats.total) return 1
  if (m.tier < 2 && m.gold === album.stats.total) return 2
  return 0
}
</script>

<style scoped>
.shelf { display: flex; flex-direction: column; gap: 28px; }
.section-title { margin-bottom: 12px; }

.covers {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 14px;
}

.cover {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: var(--radius);
  border: 1px solid var(--line);
  background: var(--surface);
  transition: transform 0.25s var(--ease), border-color 0.25s var(--ease);
}

.cover:hover { transform: translateY(-3px); border-color: var(--line-strong); }
.cover.complete { border-color: rgb(232 193 90 / 0.55); }
.cover { position: relative; }
.cover.tier-chrome { border-color: #c9d1da; }

/* Master set Or : liseré doré */
.cover.tier-gold {
  border-color: transparent;
  background: linear-gradient(var(--surface), var(--surface)) padding-box, linear-gradient(120deg, #a07414, #ffe9a0, #c8962c, #fff3c4, #a07414) border-box;
  box-shadow: 0 0 22px rgb(232 193 90 / 0.25);
}

.ribbon {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 2;
  padding: 2px 10px;
  border-radius: 99px;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #1a1206;
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.5);
}

.ribbon.gold { background: linear-gradient(110deg, #c8962c, #ffe9a0 50%, #c8962c); }
.ribbon.chrome { background: linear-gradient(110deg, #9aa3ad, #f4f7fa 50%, #9aa3ad); }

.tier-lbl { flex: 0 0 46px; font-size: 11px; font-weight: 700; color: var(--text-muted); }
.cover-progress.tier.chrome .meter > span { background: linear-gradient(90deg, #8e98a3, #f4f7fa, #8e98a3); }
.cover-progress.tier.gold .meter > span { background: linear-gradient(90deg, #a07414, #ffe9a0, #c8962c); }

/* Objectif Master set */
.master-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.master-head .section-title { margin-bottom: 4px; }
.master-intro { margin: 0 0 12px; }
.goals { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 12px; }

.goal {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--radius);
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--text);
  transition: transform 0.25s var(--ease), border-color 0.25s var(--ease);
}

.goal:hover { transform: translateY(-2px); border-color: var(--line-strong); }
.goal.chrome { border-color: rgb(201 209 218 / 0.35); }
.goal.gold { border-color: rgb(232 193 90 / 0.45); }
.goal.locked { opacity: 0.8; }
.goal.locked .meter > span { background: var(--accent) !important; }
.goal-top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.goal-title { font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.goal-tier { flex: none; font-size: 11px; font-weight: 900; letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-muted); }
.goal.gold .goal-tier { color: #e8c15a; }
.goal .small { display: inline-flex; align-items: center; gap: 4px; }
.gold { display: inline-flex; align-items: center; gap: 4px; color: #e8c15a; font-weight: 700; }

/* Couverture : photo de la carte phare, bandeau façon album Panini */
.cover-art {
  position: relative;
  height: 130px;
  overflow: hidden;
  background: radial-gradient(circle at 50% 90%, color-mix(in srgb, var(--tc) 55%, transparent), transparent 70%), #16181c;
}

.cover-art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 25%;
  filter: saturate(0.9);
  transition: transform 0.5s var(--ease);
}

.cover:hover .cover-art img { transform: scale(1.05); }

.cover-art::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 40%, rgb(16 17 20 / 0.9));
}

.cover-band {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1;
  display: flex;
  justify-content: flex-end;
  padding: 8px 12px;
}

.cover-count {
  padding: 2px 8px;
  border-radius: 99px;
  font-size: 11px;
  background: rgb(0 0 0 / 0.6);
}

.cover-body { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px 14px; }
.cover-title { font-size: 17px; font-weight: 900; line-height: 1.15; }
.cover-sub { font-size: 12px; }
.cover-progress { display: flex; align-items: center; gap: 10px; margin-top: 4px; }
.cover-progress .meter { flex: 1; }
.cover-progress .meter > span { background: var(--accent); }
.cover.complete .meter > span { background: #e8c15a; }
.small { font-size: 12px; }

.cover-reward { display: inline-flex; align-items: center; gap: 5px; color: #e8c15a; font-weight: 700; }
.cover-reward.ready { animation: glow 1.6s ease-in-out infinite alternate; }
.cover.claimed .cover-reward { color: var(--success, #3ecf8e); }

@keyframes glow {
  to { text-shadow: 0 0 10px rgb(232 193 90 / 0.8); }
}

@media (prefers-reduced-motion: reduce) {
  .cover-reward.ready { animation: none; }
}
</style>
