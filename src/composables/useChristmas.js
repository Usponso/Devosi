import { computed, ref } from 'vue'

/*
 * Noël 2026 : décor du site (neige, guirlande, bonnet) jusqu'au 1er janvier inclus, et annonce
 * des cadeaux jusqu'au 24. Les cadeaux eux-mêmes viennent du serveur (status.christmas).
 */
const GIFTS_FROM = '2026-12-24'
const DECOR_UNTIL = '2027-01-01'

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
/** Date du jour à Paris (« 2026-12-24 »), revue chaque minute pour les onglets restés ouverts */
const today = ref(dayFormat.format(new Date()))
setInterval(() => (today.value = dayFormat.format(new Date())), 60000)

const decor = computed(() => today.value <= DECOR_UNTIL)
/** Jours restants avant le premier cadeau (0 ou moins : l'événement a commencé) */
const daysLeft = computed(() => Math.round((Date.parse(GIFTS_FROM) - Date.parse(today.value)) / 86400000))

export const useChristmas = () => ({ today, decor, daysLeft })
