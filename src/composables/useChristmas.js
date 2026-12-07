import { computed, ref } from 'vue'

/*
 * Noël 2026 : calendrier de l'avent jusqu'au 26 décembre inclus, décor du site (neige, guirlande,
 * bonnet) jusqu'au 1er janvier inclus. Les cases elles-mêmes viennent du serveur (status.advent).
 */
const ADVENT_UNTIL = '2026-12-26'
const DECOR_UNTIL = '2027-01-01'

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
/** Date du jour à Paris (« 2026-12-24 »), revue chaque minute pour les onglets restés ouverts */
const today = ref(dayFormat.format(new Date()))
setInterval(() => (today.value = dayFormat.format(new Date())), 60000)

const decor = computed(() => today.value <= DECOR_UNTIL)
const advent = computed(() => today.value <= ADVENT_UNTIL)

export const useChristmas = () => ({ today, decor, advent })
