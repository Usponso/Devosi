<template>
  <nav class="cards-nav" :aria-label="$t('cardsNav.label')">
    <div class="container cn-inner">
      <div ref="scroller" class="cn-tabs">
        <router-link
          v-for="tab in tabs"
          :key="tab.to"
          :to="tab.to"
          class="cn-tab"
          :class="{ active: isActive(tab) }"
          :aria-current="isActive(tab) ? 'page' : undefined"
        >
          <Icon :name="tab.icon" :size="16" />
          <span>{{ $t(`cardsNav.${tab.key}`) }}</span>
          <span v-if="badge(tab)" class="cn-badge mono">{{ badge(tab) }}</span>
        </router-link>
      </div>
      <CoinBalance class="cn-coins" />
    </div>
  </nav>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import Icon from '@/components/Icon.vue'
import CoinBalance from './CoinBalance.vue'
import { useChristmas } from '@/composables/useChristmas'
import { useCollectionStore } from '@/stores/collectionStore'

/** Onglets communs à toutes les pages de la collection de cartes */
const TABS = [
  // `key` : libellé dans i18n/locales/*/cardsNav.js
  { to: '/profil', key: 'profile', icon: 'user', badge: 'profile' },
  { to: '/packs', key: 'packs', icon: 'package', badge: 'packs' },
  { to: '/quetes', key: 'quests', icon: 'trophy', badge: 'quests' },
  { to: '/succes', key: 'achievements', icon: 'star', badge: 'achievements' },
  { to: '/boutique', key: 'shop', icon: 'cart' },
  { to: '/collection', key: 'collection', icon: 'album' },
  { to: '/atelier', key: 'atelier', icon: 'hammer' },
  { to: '/echanges', key: 'trades', icon: 'swap', badge: 'trades' },
  { to: '/joueurs', key: 'players', icon: 'users', badge: 'friends' },
]

// Calendrier de l'avent, juste après les packs, le temps de l'événement
const ADVENT_TAB = { to: '/avent', key: 'advent', icon: 'gift', badge: 'advent' }
const { advent } = useChristmas()
const tabs = computed(() => (advent.value ? [...TABS.slice(0, 2), ADVENT_TAB, ...TABS.slice(2)] : TABS))

const route = useRoute()
const col = useCollectionStore()
const scroller = ref(null)

/** Ma page publique (/joueurs/mon-pseudo) compte comme « Mon profil », pas comme « Joueurs » */
const isMine = (path) => {
  const name = col.profile?.username
  return Boolean(name) && path.toLowerCase() === `/joueurs/${name}`.toLowerCase()
}
const isActive = (tab) =>
  tab.to === '/profil' ? route.path === '/profil' || isMine(route.path) : route.path.startsWith(tab.to) && !(tab.to === '/joueurs' && isMine(route.path))

/** Complétion du profil tant qu'il reste quelque chose à faire, ou la récompense à récupérer */
function profileBadge() {
  const c = col.profile?.completion
  if (!c || c.rewarded || !col.isPlayer) return 0
  return c.percent >= 100 ? '+200' : `${c.percent} %`
}

function badge(tab) {
  if (tab.badge === 'profile') return profileBadge()
  if (tab.badge === 'packs') return col.packsToOpen
  if (tab.badge === 'advent') return col.adventReady
  if (tab.badge === 'quests') return col.questsReady
  if (tab.badge === 'achievements') return col.achievementsReady
  if (tab.badge === 'trades') return col.tradesReady
  if (tab.badge === 'friends') return col.friendRequests
  return 0
}

// Mobile : l'onglet actif reste visible dans la barre qui défile
watch(
  () => route.path,
  async () => {
    await nextTick()
    scroller.value?.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  },
  { immediate: true },
)
</script>

<style scoped>
.cards-nav {
  position: sticky;
  top: var(--header-h);
  z-index: 90;
  /* Fond opaque : un flou serait recalculé à chaque image pendant le défilement */
  background: var(--bg);
  border-bottom: 1px solid var(--line);
}

.cn-inner {
  display: flex;
  align-items: center;
  gap: 12px;
}

.cn-tabs {
  flex: 1;
  min-width: 0;
  display: flex;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
}

.cn-tabs::-webkit-scrollbar { display: none; }

.cn-tab {
  position: relative;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 14px 12px;
  font-size: 14px;
  font-weight: 700;
  color: var(--text-muted);
  transition: color var(--t);
}

.cn-tab::after {
  content: '';
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 0;
  height: 2px;
  border-radius: 1px;
  background: var(--accent);
  transform: scaleX(0);
  transition: transform 0.35s var(--ease);
}

.cn-tab:hover,
.cn-tab.active { color: var(--text); }
.cn-tab.active::after { transform: scaleX(1); }

.cn-badge {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  display: grid;
  place-items: center;
  border-radius: 99px;
  font-size: 11px;
  font-weight: 700;
  color: var(--on-accent);
  background: var(--accent);
}

.cn-coins { flex-shrink: 0; }

@media (max-width: 640px) {
  .cn-tab { padding: 12px 10px; font-size: 13px; }
  .cn-coins { display: none; }
}
</style>
