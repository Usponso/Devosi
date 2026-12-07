<template>
  <header class="header" :class="{ scrolled }">
    <div class="container header-inner">
      <router-link to="/" class="logo" :aria-label="$t('nav.homeLink')">
        <!-- Décor des fêtes : bonnet ou chapeau pointu sur le logo, guirlande sous l'en-tête -->
        <svg v-if="theme === 'christmas'" class="hat" viewBox="0 0 30 24" aria-hidden="true">
          <path d="M5 18C7 8 13 2 20 4c4 1 6 5 7 9-3-3-5-3-6-2l3 7z" fill="#e01b24" />
          <rect x="2" y="16.5" width="24" height="6" rx="3" fill="#fff" />
          <circle cx="27" cy="14" r="3" fill="#fff" />
        </svg>
        <svg v-else-if="theme === 'newyear'" class="hat party" viewBox="0 0 24 28" aria-hidden="true">
          <path d="M12 4 21 25Q12 29 3 25z" fill="#e8c15a" />
          <path d="m9.5 10 6.5 3M7 16l11 4M4.5 22l8 4" stroke="#7a1020" stroke-width="2.2" />
          <circle cx="12" cy="4" r="3.5" fill="#fff3c4" />
        </svg>
        <span class="logo-d">D</span>evosi
        <span class="logo-stripe" aria-hidden="true"></span>
      </router-link>

      <nav class="nav" :aria-label="$t('nav.main')">
        <router-link
          v-for="item in NAV_ITEMS"
          :key="item.to"
          :to="item.to"
          class="nav-link"
          :class="{ active: isActive(item), featured: item.featured }"
        >
          <template v-if="item.featured">
            <Icon :name="item.icon" :size="15" />
            <span class="featured-label">{{ $t(item.label) }}</span>
            <span v-if="packBadge" class="nav-badge mono" :aria-label="$t('nav.packsPending', packBadge)">{{ packBadge }}</span>
          </template>
          <template v-else>
            {{ $t(item.label) }}
            <span v-if="item.badge === 'predictions' && col.raceRewardsReady" class="nav-dot" :aria-label="$t('nav.predictionRewards')"></span>
          </template>
        </router-link>
      </nav>

      <div class="header-tools">
        <label class="season" :class="{ loading: store.loading }">
          <span class="sr-only">{{ $t('nav.season') }}</span>
          <select :value="selectedValue" :disabled="store.loading" @change="onSeasonChange">
            <option value="current">{{ currentYear }}</option>
            <option v-for="year in seasonYears" :key="year" :value="year">{{ year }}</option>
          </select>
          <Icon name="chevron-down" :size="14" class="season-chevron" />
        </label>

        <button class="team-chip" :aria-label="chipLabel" @click="prefs.pickerOpen = true">
          <span class="team-dot"></span>
          <span class="team-chip-name">{{ prefs.favoriteTeam?.name ?? $t('nav.myTeam') }}</span>
        </button>

        <AccountMenu />
      </div>
    </div>
    <div v-if="theme" class="garland" :class="theme" aria-hidden="true"><i v-for="i in 28" :key="i"></i></div>
  </header>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import Icon from './Icon.vue'
import AccountMenu from './AccountMenu.vue'
import { NAV_ITEMS, isNavActive } from './navItems'
import { useF1Store } from '@/stores/f1Store'
import { usePrefsStore } from '@/stores/prefsStore'
import { usePackBadge } from '@/composables/usePackBadge'
import { useHolidays } from '@/composables/useHolidays'
import { useCollectionStore } from '@/stores/collectionStore'

const { t } = useI18n()
const store = useF1Store()
const prefs = usePrefsStore()
const packBadge = usePackBadge()
const { theme } = useHolidays()
const col = useCollectionStore()
const route = useRoute()
const router = useRouter()

const currentYear = new Date().getFullYear()
const seasonYears = computed(() => {
  const years = []
  for (let y = currentYear - 1; y >= 1950; y--) years.push(y)
  return years
})

const selectedValue = computed(() =>
  store.season === 'current' || String(store.season) === String(currentYear) ? 'current' : store.season,
)

const chipLabel = computed(() => t('nav.favoriteTeam', { team: prefs.favoriteTeam?.name ?? t('nav.none') }))

const isActive = (item) => isNavActive(item, route.path)

async function onSeasonChange(event) {
  await store.changeSeason(event.target.value)
  // Une fiche détail peut ne pas exister dans la nouvelle saison : retour à la liste
  if (Object.keys(route.params).length) router.push(route.matched[0]?.path.split('/:')[0] || '/')
}

const scrolled = ref(false)
const onScroll = () => (scrolled.value = window.scrollY > 8)
onMounted(() => window.addEventListener('scroll', onScroll, { passive: true }))
onUnmounted(() => window.removeEventListener('scroll', onScroll))
</script>

<style scoped>
.header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 100;
  height: var(--header-h);
  border-bottom: 1px solid transparent;
  transition: background var(--t), border-color var(--t);
}

.header.scrolled {
  /* Fond presque opaque plutôt qu'un flou : le lien « Cartes » s'anime en continu et
     un backdrop-filter serait recalculé à chaque image */
  background: rgb(11 12 15 / 0.96);
  border-bottom-color: var(--line);
}

.header-inner {
  display: flex;
  align-items: center;
  gap: 24px;
  height: 100%;
}

.logo {
  position: relative;
  font-size: 22px;
  font-weight: 900;
  letter-spacing: -0.02em;
  text-transform: uppercase;
  line-height: 1;
}

.logo-d { color: var(--accent); }

.hat {
  position: absolute;
  top: -13px;
  left: -8px;
  width: 23px;
  height: 18px;
  transform: rotate(-14deg);
}

/* Nouvel An : chapeau pointu */
.hat.party { top: -15px; left: -5px; width: 17px; height: 20px; transform: rotate(-18deg); }

/* Petites ampoules le long du bord bas de l'en-tête */
.garland {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -4px;
  display: flex;
  justify-content: space-around;
  overflow: hidden;
  border-top: 1px solid rgb(47 158 95 / 0.7);
  pointer-events: none;
}

.garland i {
  --b: #ff4d4d;
  flex: none;
  width: 5px;
  height: 7px;
  border-radius: 40% 40% 50% 50%;
  background: var(--b);
  box-shadow: 0 0 6px var(--b);
  animation: twinkle 1.6s ease-in-out infinite alternate;
}

.garland i:nth-child(4n + 2) { --b: #ffd65a; animation-delay: -0.4s; }
.garland i:nth-child(4n + 3) { --b: #3ecf8e; animation-delay: -0.8s; }
.garland i:nth-child(4n) { --b: #5ad1ff; animation-delay: -1.2s; }

/* Nouvel An : or et argent */
.garland.newyear { border-top-color: rgb(232 193 90 / 0.7); }
.garland.newyear i { --b: #ffd65a; }
.garland.newyear i:nth-child(3n) { --b: #e6ebf2; }
.garland.newyear i:nth-child(5n) { --b: #fff3c4; }

@keyframes twinkle { to { opacity: 0.3; } }

.logo-stripe {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -5px;
  height: 2px;
  background: linear-gradient(90deg, var(--accent), transparent);
}

.nav {
  display: flex;
  gap: 4px;
  margin-left: 16px;
}

.nav-link {
  position: relative;
  padding: 8px 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-muted);
  transition: color var(--t);
}

.nav-link::after {
  content: '';
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 2px;
  height: 2px;
  border-radius: 1px;
  background: var(--accent);
  transform: scaleX(0);
  transition: transform 0.35s var(--ease);
}

.nav-link:hover,
.nav-link.active { color: var(--text); }
.nav-link.active::after { transform: scaleX(1); }

.nav-link.featured {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: 8px;
  padding: 6px 14px;
  border-radius: 99px;
  color: var(--text);
  border: 1.5px solid transparent;
  background:
    linear-gradient(var(--surface-2), var(--surface-2)) padding-box,
    conic-gradient(from var(--holo-spin), #ff4fd8, #5ad1ff, #ffe066, #7dff9b, #ff4fd8) border-box;
  box-shadow: 0 0 18px rgb(255 79 216 / 0.16);
  animation: holo-spin 6s linear infinite;
  transition: transform 0.25s var(--ease), box-shadow 0.25s var(--ease);
}

.nav-link.featured::after { display: none; }

.nav-link.featured:hover,
.nav-link.featured.active {
  transform: translateY(-1px);
  box-shadow: 0 0 24px rgb(255 79 216 / 0.3), 0 0 10px rgb(90 209 255 / 0.25);
}

.nav-link.featured.active {
  background:
    linear-gradient(var(--surface-3), var(--surface-3)) padding-box,
    conic-gradient(from var(--holo-spin), #ff4fd8, #5ad1ff, #ffe066, #7dff9b, #ff4fd8) border-box;
}

.featured-label {
  background: linear-gradient(100deg, #fff 40%, #ffc6f2 47%, #9be8ff 53%, #fff 60%);
  background-size: 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: label-shine 4.5s ease-in-out infinite;
}

.nav-dot {
  position: absolute;
  top: 6px;
  right: 4px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
}

.nav-badge {
  position: absolute;
  top: -7px;
  right: -7px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  display: grid;
  place-items: center;
  border-radius: 99px;
  font-size: 11px;
  font-weight: 700;
  background: var(--accent);
  color: var(--on-accent);
  animation: badge-ping 2s ease-out infinite;
}

/* Lien « Cartes » mis en avant : contour holographique comme les cartes Mythiques */
@property --holo-spin {
  syntax: '<angle>';
  inherits: false;
  initial-value: 0deg;
}

@keyframes holo-spin {
  to { --holo-spin: 360deg; }
}

@keyframes label-shine {
  0%, 55% { background-position: 120% 0; }
  100% { background-position: -120% 0; }
}

@keyframes badge-ping {
  0% { box-shadow: 0 0 0 2px var(--bg), 0 0 0 2px rgb(var(--accent-rgb) / 0.7); }
  80%, 100% { box-shadow: 0 0 0 2px var(--bg), 0 0 0 9px rgb(var(--accent-rgb) / 0); }
}

@media (prefers-reduced-motion: reduce) {
  .nav-link.featured, .featured-label, .nav-badge, .garland i { animation: none; }
}

.header-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.season {
  position: relative;
  display: flex;
  align-items: center;
}

.season select {
  appearance: none;
  font-family: var(--mono);
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 99px;
  padding: 7px 30px 7px 14px;
  cursor: pointer;
  transition: border-color var(--t);
}

.season select:hover { border-color: var(--line-strong); }
.season select option { background: var(--surface); }
.season-chevron { position: absolute; right: 10px; pointer-events: none; color: var(--text-muted); }
.season.loading .season-chevron { animation: pulse 1s infinite; }

.team-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 14px 7px 10px;
  border-radius: 99px;
  font-size: 13px;
  font-weight: 700;
  background: var(--accent-soft);
  border: 1px solid var(--accent-line);
  transition: border-color var(--t);
}

.team-chip:hover { border-color: var(--accent); }

.team-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 10px var(--accent);
}

/* Écrans moyens : liens resserrés, écurie en pastille seule */
@media (max-width: 1180px) {
  .nav { margin-left: 8px; gap: 0; }
  .nav-link { padding: 8px 9px; }
  .nav-link::after { left: 9px; right: 9px; }
  .team-chip-name { display: none; }
  .team-chip { padding: 9px; }
}

@media (max-width: 860px) {
  .nav { display: none; }
  .header {
    background: rgb(11 12 15 / 0.96);
    border-bottom-color: var(--line);
  }
}

@media (max-width: 420px) {
  .team-chip-name { display: none; }
  .team-chip { padding: 9px; }
}

@media (max-width: 640px) {
  .garland i:nth-child(2n) { display: none; }
  .garland i:nth-child(4n + 1) { --b: #ffd65a; }
}
</style>
