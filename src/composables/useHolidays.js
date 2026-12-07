import { computed, ref } from 'vue'

/*
 * Fêtes de fin d'année (heure de Paris) :
 *  - décor de Noël jusqu'au 31 décembre, calendrier de l'avent jusqu'au 26 inclus ;
 *  - compte à rebours le 31 décembre dès 18 h ;
 *  - décor et cadeau du Nouvel An du 1er au 3 janvier inclus.
 * Les cadeaux eux-mêmes viennent du serveur (status.advent et status.new_year).
 */
const ADVENT_UNTIL = '2026-12-26'
const NEW_YEAR = Date.parse('2027-01-01T00:00:00+01:00')
const NEW_YEAR_END = Date.parse('2027-01-04T00:00:00+01:00')
const COUNTDOWN_FROM = NEW_YEAR - 6 * 3600000

/** En développement, `?date=2026-12-31T23:59:50` simule une date pour voir un décor à l'avance */
const simulated = import.meta.env.DEV ? Date.parse(new URLSearchParams(window.location.search).get('date')) : NaN
const offset = simulated ? simulated - Date.now() : 0

const now = ref(Date.now() + offset)
/** Chaque seconde autour du compte à rebours, sinon chaque minute (onglets restés ouverts) */
function tick() {
  now.value = Date.now() + offset
  const near = now.value > COUNTDOWN_FROM - 60000 && now.value < NEW_YEAR
  setTimeout(tick, near ? 1000 - (now.value % 1000) : 60000)
}
tick()

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
/** Date du jour à Paris : « 2026-12-24 » */
const today = computed(() => dayFormat.format(now.value))
/** Décor du site : 'christmas', 'newyear' ou null */
const theme = computed(() => (now.value < NEW_YEAR ? 'christmas' : now.value < NEW_YEAR_END ? 'newyear' : null))
const advent = computed(() => today.value <= ADVENT_UNTIL)
/** Secondes avant minuit le soir du 31 décembre, 0 sinon */
const countdown = computed(() =>
  now.value >= COUNTDOWN_FROM && now.value < NEW_YEAR ? Math.ceil((NEW_YEAR - now.value) / 1000) : 0,
)
/** Les douze coups de minuit viennent de sonner (bouquet de feux d'artifice) */
const justStruck = () => now.value >= NEW_YEAR && now.value < NEW_YEAR + 60000

export const useHolidays = () => ({ today, theme, advent, countdown, justStruck })
