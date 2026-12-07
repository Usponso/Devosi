import { defineStore } from 'pinia'
import { usePrefsStore } from '@/stores/prefsStore'
// Libellés traduits au chargement du module : changer de langue recharge la page
import { locale, t } from '@/i18n'
import { TITLE_STYLE_CLASS, titleStyleOf } from '@/utils/cards'
import {
  cancelTrade,
  fetchTrades,
  proposeTrade,
  respondTrade,
  claimAchievement,
  claimProfileReward,
  fetchAchievements,
  saveBadges,
  buyGpPack,
  claimLoginStreak,
  openMysteryCard,
  openAdventDoor,
  claimNewYearGift,
  buyPack,
  claimPrediction,
  fetchEditionCards,
  fetchPredictions,
  savePrediction,
  claimAlbum,
  claimQuest,
  fetchMyAlbums,
  fetchMyAlbumTiers,
  claimAlbumTier,
  fetchQuests,
  redeemCode,
  rerollQuest,
  craftCard,
  currentUser,
  recycleCard,
  recycleDuplicates,
  tradeUp,
  upgradeCard,
  resetSession,
  fetchMyCards,
  fetchFantasy,
  saveLineup,
  claimFantasy,
  fetchMySerials,
  fetchSerialCounts,
  fetchMyProfile,
  fetchPackStatus,
  fetchFriends,
  isCollectionConfigured,
  removeFriend,
  respondFriendRequest,
  saveAvatar,
  saveTeam,
  saveShowInTicker,
  saveTitle,
  saveTitleStyle,
  sendFriendRequest,
  openPack,
  openWelcomePack,
  peekPackStatus,
  saveShowcase,
  saveUsername,
  saveLanguage,
} from '@/services/collection'

/**
 * Probabilité par carte (%) et valeur en Pièces (recyclage / fabrication) — à garder
 * synchronisées avec public._roll_rarity() et public._card_value() (supabase/migrations)
 */
// points : poids de la carte dans le score du classement (_rarity_points côté serveur)
export const RARITIES = [
  { id: 'common', label: t('rarity.common'), odds: 88.94, recycle: 5, craft: 20, points: 1 },
  { id: 'rare', label: t('rarity.rare'), odds: 9.7, recycle: 20, craft: 80, points: 3 },
  { id: 'epic', label: t('rarity.epic'), odds: 1.02, recycle: 100, craft: 400, points: 10 },
  { id: 'legendary', label: t('rarity.legendary'), odds: 0.32, recycle: 400, craft: 1600, points: 25 },
  { id: 'mythic', label: t('rarity.mythic'), odds: 0.02, recycle: 2000, craft: 8000, points: 100 },
]
export const CARDS_PER_PACK = 5
/** Vitesse supérieure : doublons consommés pour une carte de la rareté supérieure */
export const TRADE_UP_COST = 5
/** Finitions : exemplaires nécessaires (tous consommés sauf un) et multiplicateur de points au classement */
export const FINISHES = [
  { id: 0, label: t('finish.0'), multiplier: 1 },
  { id: 1, label: t('finish.1'), copies: 5, multiplier: 2 },
  { id: 2, label: t('finish.2'), copies: 10, multiplier: 3 },
]
export const RARITY_VALUE = Object.fromEntries(RARITIES.map((r) => [r.id, r]))

/** Chance (0..1) qu'un pack contienne au moins une carte de cette rareté */
export const packChance = (rarity) => 1 - (1 - rarity.odds / 100) ** CARDS_PER_PACK
export const RARITY_RANK = Object.fromEntries(RARITIES.map((r, i) => [r.id, i]))
export const RARITY_LABEL = Object.fromEntries(RARITIES.map((r) => [r.id, r.label]))

export const CARD_TYPES = [
  'driver',
  'team',
  'gp',
  'moment',
  'masterpiece',
  'poster',
  'stained_glass',
  'playing_card',
  'event',
].map((id) => ({ id, label: t(`cardTypes.${id}`) }))
export const TYPE_LABEL = Object.fromEntries(CARD_TYPES.map(({ id }) => [id, t(`cardType.${id}`)]))
/** Vitraux numérotés : chances par pack (public._gp_setting('glass_odds'), en pour mille) */
export const GLASS_ODDS = 2 / 1000
/** « 1 pack sur N », arrondi à la dizaine */
export const GLASS_PACKS = Math.round(1 / GLASS_ODDS / 10) * 10

let catalogPromise = null

/**
 * Catalogue des cartes ; en anglais, la surcouche catalog.en.json remplace les textes français
 * (noms des GP, Moments, vitraux, cartes à jouer, affiches, albums)
 */
async function importCatalog() {
  const catalog = (await import('@/data/catalog.json')).default
  if (locale() !== 'en') return catalog
  const en = (await import('@/data/catalog.en.json')).default
  return {
    ...catalog,
    cards: catalog.cards.map((c) => (en.cards[c.id] ? { ...c, ...en.cards[c.id] } : c)),
    albums: catalog.albums.map((a) => (en.albums[a.id] ? { ...a, ...en.albums[a.id] } : a)),
  }
}

export const useCollectionStore = defineStore('collection', {
  state: () => ({
    configured: isCollectionConfigured,
    noSession: false, // visiteur qui n'a jamais ouvert l'onglet Cartes
    cards: [], // catalogue complet
    albums: [], // classeur : [{ id, section, title, subtitle, reward, cover, cards: [id] }]
    claimedAlbums: new Set(), // albums dont la récompense a été récupérée
    albumTiers: new Map(), // Master set : album → palier récupéré (1 Chrome, 2 Or)
    ready: false, // collection du joueur chargée (init terminé)
    owned: new Map(), // card_id → nombre d'exemplaires
    finishes: new Map(), // card_id → finition débloquée (1 Chrome, 2 Or)
    obtained: new Map(), // card_id → date de la première obtention (ms)
    serials: new Map(), // carte numérotée → ses numéros d'exemplaire, du plus petit au plus grand
    serialCounts: new Map(), // carte numérotée → { given, total } exemplaires distribués
    status: null, // réserve de packs (serveur)
    profile: null, // { username, showcase, avatar, title, team, permanent, requests }
    friends: null, // { friends, incoming, outgoing } (chargé à la demande)
    quests: null, // quêtes du jour (chargées par la page Packs)
    predictions: null, // pronostics : { season, next, history, total, rank, players }
    fantasy: null, // Écurie du week-end : { season, next, history, total, rank, players }
    achievements: null, // succès : { achievements, badges }
    trades: null, // échanges : { trades, pending_sent, max_pending, today, daily }
    email: null, // email du compte (null pour une session invité)
    clockOffset: 0, // écart horloge serveur - horloge locale (ms)
    loading: false,
    error: null,
  }),

  getters: {
    byId: (state) => new Map(state.cards.map((c) => [c.id, c])),
    /** Éditions vainqueur : cartes uniques, distribuées 7 jours après chaque GP */
    editionCards: (state) => state.cards.filter((c) => c.edition),
    /**
     * Cartes de la collection (listes et compteurs) : le catalogue, plus les éditions
     * possédées et celle encore en jeu (les anciennes ne sont plus distribuées)
     */
    collectionCards: (state) => {
      const active = state.status?.edition?.card
      return state.cards.filter((c) => !c.edition || state.owned.has(c.id) || c.id === active)
    },
    ownedCount: (state) => state.owned.size,
    isGuest: (state) => !state.profile?.permanent,
    showcase: (state) => state.profile?.showcase ?? [],
    /** Compte pouvant avoir des amis : relié à un email et doté d'un pseudo */
    isPlayer: (state) => Boolean(state.profile?.permanent && state.profile?.username),
    /** Demandes d'amis reçues en attente */
    friendRequests: (state) => state.friends?.incoming.length ?? state.profile?.requests ?? 0,
    coins: (state) => state.status?.coins ?? 0,
    /**
     * Progression des albums : Map(id → { owned, total, complete, claimed, master }).
     * `master` (null pour un album sans finition, comme les Vitraux) : cartes en Chrome ou
     * mieux, cartes en Or, et palier déjà récupéré (0, 1 Chrome, 2 Or)
     */
    albumStats(state) {
      const byId = this.byId
      return new Map(
        state.albums.map((album) => {
          let owned = 0
          let chrome = 0
          let gold = 0
          for (const id of album.cards) {
            if (!state.owned.has(id)) continue
            owned++
            const f = state.finishes.get(id) ?? 0
            if (f >= 1) chrome++
            if (f >= 2) gold++
          }
          const total = album.cards.length
          const finishable = album.cards.every((id) => !byId.get(id)?.printRun)
          return [album.id, {
            owned,
            total,
            complete: owned === total,
            claimed: state.claimedAlbums.has(album.id),
            master: finishable ? { chrome, gold, tier: state.albumTiers.get(album.id) ?? 0 } : null,
          }]
        }),
      )
    },
    /** Albums complets dont la récompense attend d'être récupérée */
    albumsToClaim(state) {
      return state.albums.filter((a) => {
        const s = this.albumStats.get(a.id)
        return s.complete && !s.claimed
      }).length
    },
    /** Week-end de course en cours : { season, round, name, circuit, ends_at, free, packs, left, price } */
    gpWeekend: (state) => state.status?.gp ?? null,
    /** Nouveau joueur : pack de bienvenue pas encore ouvert */
    welcomeAvailable: (state) => Boolean(state.status?.welcome),
    /** Packs GP à ouvrir : l'offert du jour et ceux achetés */
    gpPacksToOpen: (state) => (state.status?.gp ? Number(state.status.gp.free) + state.status.gp.packs : 0),
    /** Tous les packs à ouvrir : réserve rechargée (10 max), réserve bonus, packs spéciaux et GP */
    packsToOpen(state) {
      if (!state.status) return 0
      return (
        state.status.available + (state.status.bonus ?? 0) + (state.status.special ?? 0) + this.gpPacksToOpen + Number(this.welcomeAvailable)
      )
    },
    /** Cases du calendrier de l'avent à ouvrir */
    adventReady: (state) => (state.status?.advent ? state.status.advent.day - state.status.advent.doors.length : 0),
    /** Cadeau du Nouvel An à ouvrir (0 ou 1) */
    newYearReady: (state) => Number(state.status?.new_year?.opened === false),
    /** Propositions d'échange reçues en attente */
    tradesReady: (state) => state.status?.trades_ready ?? 0,
    /** Succès débloqués dont la récompense attend */
    achievementsReady: (state) => state.status?.achievements_ready ?? 0,
    /** Pronostics notés dont les gains attendent */
    predictionsReady: (state) => state.status?.predictions_ready ?? 0,
    /** Récompenses de l'Écurie du week-end à récupérer */
    fantasyReady: (state) => state.status?.fantasy_ready ?? 0,
    /** Pastille du menu Pronostics : pronostics et écuries notés à récupérer */
    raceRewardsReady() {
      return this.predictionsReady + this.fantasyReady
    },
    /** Quêtes terminées dont la récompense attend */
    questsReady: (state) => state.status?.quests_ready ?? 0,
    /** Pastille du menu : packs à ouvrir et récompenses de quêtes (pack de bienvenue et 3 packs offerts à un nouveau visiteur) */
    packBadge(state) {
      if (!state.status) return state.noSession ? 4 : 0
      return this.packsToOpen + this.questsReady + this.achievementsReady + this.tradesReady + this.adventReady + this.newYearReady
    },
    /** Doublons par rareté : { common: { copies, value }, … } */
    duplicates(state) {
      const out = Object.fromEntries(RARITIES.map((r) => [r.id, { copies: 0, value: 0 }]))
      const byId = this.byId
      for (const [id, count] of state.owned) {
        const card = byId.get(id)
        // Les vitraux numérotés ne se recyclent pas
        if (!card || count < 2 || card.printRun) continue
        out[card.rarity].copies += count - 1
        out[card.rarity].value += (count - 1) * RARITY_VALUE[card.rarity].recycle
      }
      return out
    },
    /** Instant (horloge locale) du prochain pack, ou null si la réserve est pleine */
    nextPackAt: (state) =>
      state.status?.next_at ? new Date(state.status.next_at).getTime() - state.clockOffset : null,
  },

  actions: {
    async loadCatalog() {
      if (this.cards.length) return
      catalogPromise ??= importCatalog()
      const [catalog, editions] = await Promise.all([catalogPromise, fetchEditionCards().catch(() => [])])
      this.albums = catalog.albums ?? []
      this.cards = [...catalog.cards, ...this.toEditionCards(editions, catalog.cards)]
    },

    /** Éditions : la carte du vainqueur, avec son propre id et le Grand Prix */
    toEditionCards(editions, cards = this.cards) {
      const base = new Map(cards.map((c) => [c.id, c]))
      return editions
        .filter((e) => base.has(e.base))
        .map((e) => ({ ...base.get(e.base), id: e.id, edition: { season: e.season, round: e.round, name: e.name } }))
    },

    /** Recharge les éditions si une carte reçue est inconnue (édition créée après le chargement) */
    async ensureCards(ids) {
      await this.loadCatalog()
      if (ids.every((id) => this.byId.has(id))) return
      const known = new Set(this.cards.map((c) => c.id))
      const fresh = this.toEditionCards(await fetchEditionCards()).filter((c) => !known.has(c.id))
      this.cards = [...this.cards, ...fresh]
    },

    setStatus(status) {
      this.status = status
      this.clockOffset = new Date(status.server_now).getTime() - Date.now()
    },

    async refreshStatus() {
      this.setStatus(await fetchPackStatus())
    },

    /** Réserve seule (accueil) : ne crée pas de session invité ; false si aucune session */
    async peekStatus() {
      if (!this.configured) return false
      if (this.status) return true
      const status = await peekPackStatus()
      if (status) this.setStatus(status)
      this.noSession = !status
      // Session existante : profil pour le menu du compte (avatar, pseudo, demandes d'amis)
      if (status && !this.profile) this.profile = await fetchMyProfile().catch(() => null)
      return Boolean(status)
    },

    async init() {
      if (!this.configured || this.loading) return
      this.loading = true
      this.error = null
      try {
        const [, status, mine, profile, user, claimed, serials, tiers] = await Promise.all([
          this.loadCatalog(),
          fetchPackStatus(),
          fetchMyCards(),
          fetchMyProfile(),
          currentUser(),
          fetchMyAlbums(),
          fetchMySerials(),
          fetchMyAlbumTiers(),
        ])
        this.claimedAlbums = claimed
        this.albumTiers = tiers
        this.setStatus(status)
        this.owned = mine.owned
        this.finishes = mine.finishes
        this.obtained = mine.obtained
        this.serials = serials
        this.loadSerialCounts()
        this.profile = profile
        this.email = user?.is_anonymous ? null : user?.email ?? null
        this.ready = true
        // Langue de l'app enregistrée sur le compte (notifications et emails dans cette langue)
        if (user && user.user_metadata?.lang !== locale()) saveLanguage(locale()).catch((err) => console.warn('[Langue]', err))
        // Profil public sans écurie : on reprend l'écurie favorite choisie dans l'app
        const favorite = usePrefsStore().favoriteTeamId
        if (this.isPlayer && !profile.team && favorite) this.setTeam(favorite).catch(() => {})
      } catch (err) {
        console.error('[Collection]', err)
        this.error = err.message
      } finally {
        this.loading = false
      }
    },

    /** Après connexion / déconnexion : tout recharger pour le nouveau compte */
    async reload() {
      resetSession()
      this.owned = new Map()
      this.finishes = new Map()
      this.obtained = new Map()
      this.serials = new Map()
      this.claimedAlbums = new Set()
      this.albumTiers = new Map()
      this.ready = false
      this.status = null
      this.profile = null
      this.friends = null
      this.quests = null
      this.predictions = null
      this.fantasy = null
      this.achievements = null
      this.trades = null
      this.email = null
      this.loading = false
      await this.init()
    },

    async setUsername(username) {
      this.profile = await saveUsername(username)
    },

    /** Ajoute ou retire une carte de la vitrine (5 max) */
    async toggleShowcase(cardId) {
      const current = this.showcase
      const next = current.includes(cardId) ? current.filter((id) => id !== cardId) : [...current, cardId]
      if (next.length > 5) throw Object.assign(new Error('5 cartes maximum'), { code: 'SHOWCASE_FULL' })
      this.profile = await saveShowcase(next)
    },

    /** Nouvel ordre de la vitrine (affiché tout de suite, annulé si le serveur refuse) */
    async setShowcase(ids) {
      const previous = this.profile
      this.profile = { ...previous, showcase: ids }
      try {
        this.profile = await saveShowcase(ids)
      } catch (err) {
        this.profile = previous
        throw err
      }
    },

    /** Nouvelles cartes : obtenues maintenant (tri « plus récentes ») */
    markObtained(ids) {
      if (!ids.length) return
      const obtained = new Map(this.obtained)
      ids.forEach((id) => obtained.has(id) || obtained.set(id, Date.now()))
      this.obtained = obtained
    },

    async setAvatar(cardId) {
      this.profile = await saveAvatar(cardId)
    },

    async setTitle(albumId) {
      this.profile = await saveTitle(albumId)
    },

    /** Style de mon titre : 0 normal, 1 argenté, 2 or, null le meilleur débloqué */
    async setTitleStyle(style) {
      this.profile = await saveTitleStyle(style)
    },

    /** Apparaître (ou non) dans le bandeau « En direct » */
    async setShowInTicker(show) {
      this.profile = await saveShowInTicker(show)
    },

    async setTeam(teamId) {
      this.profile = await saveTeam(teamId)
    },

    async loadQuests() {
      const { status, ...quests } = await fetchQuests()
      this.quests = quests
      this.setStatus(status)
      return quests
    },

    /** Après une action du jeu : les quêtes affichées ont pu avancer */
    refreshQuests() {
      if (this.quests) this.loadQuests().catch(() => {})
    },

    /** Récupère la récompense d'une quête ; renvoie { reward, bonus } */
    async claimQuest(slot) {
      const { status, reward, bonus, ...quests } = await claimQuest(slot)
      this.quests = quests
      this.setStatus(status)
      return { reward, bonus }
    },

    /** Utilise un code promo ; renvoie { coins, packs } ou lève une erreur avec son code */
    async redeemCode(code) {
      const res = await redeemCode(code)
      if (res.error) throw Object.assign(new Error(res.error), { code: res.error })
      this.setStatus(res.status)
      return { coins: res.coins, packs: res.packs }
    },

    async rerollQuest(slot) {
      const { status, ...quests } = await rerollQuest(slot)
      this.quests = quests
      this.setStatus(status)
    },

    async loadTrades() {
      this.trades = await fetchTrades()
      return this.trades
    },

    async proposeTrade(username, give, take) {
      this.trades = await proposeTrade(username, give, take)
    },

    async cancelTrade(id) {
      this.trades = await cancelTrade(id)
      this.refreshStatus().catch(() => {})
    },

    /**
     * Accepte ou refuse une proposition. Échange conclu : la collection, la vitrine et
     * l'avatar sont relus (cartes reçues et données). Renvoie les cartes reçues.
     */
    async respondTrade(id, accept) {
      const { error, received, ...trades } = await respondTrade(id, accept)
      this.trades = trades
      this.refreshStatus().catch(() => {})
      if (error) throw Object.assign(new Error(error), { code: error })
      if (!accept) return []
      const before = new Set(this.owned.keys())
      const mySerials = this.serials
      const [mine, profile, serials] = await Promise.all([fetchMyCards(), fetchMyProfile(), fetchMySerials()])
      this.owned = mine.owned
      this.finishes = mine.finishes
      this.obtained = mine.obtained
      this.serials = serials
      this.profile = profile
      this.refreshQuests()
      return (received ?? []).map((cardId) => ({
        ...this.byId.get(cardId),
        isNew: !before.has(cardId),
        // Carte numérotée : le numéro reçu, pas un de ceux que j'avais déjà
        serial: serials.get(cardId)?.find((n) => !mySerials.get(cardId)?.includes(n)),
      }))
    },

    async loadAchievements() {
      const { status, ...achievements } = await fetchAchievements()
      this.achievements = achievements
      this.setStatus(status)
      return achievements
    },

    /** Récupère la récompense d'un succès ; renvoie les Pièces gagnées */
    async claimAchievement(id) {
      const { status, coins, ...achievements } = await claimAchievement(id)
      this.achievements = achievements
      this.setStatus(status)
      return coins
    },

    async setBadges(ids) {
      const { status, ...achievements } = await saveBadges(ids)
      this.achievements = achievements
      this.setStatus(status)
      // Badges et complétion du profil
      this.profile = await fetchMyProfile()
    },

    /** Récompense du profil complet ; renvoie les Pièces gagnées */
    async claimProfileReward() {
      const { coins, profile, status } = await claimProfileReward()
      this.profile = profile
      this.setStatus(status)
      return coins
    },

    async loadFantasy() {
      const { status, ...fantasy } = await fetchFantasy()
      this.fantasy = fantasy
      this.setStatus(status)
      return fantasy
    },

    async saveLineup(season, round, lineup) {
      const { status, ...fantasy } = await saveLineup(season, round, lineup)
      this.fantasy = fantasy
      this.setStatus(status)
    },

    /** Récupère la récompense d'une course ; renvoie { coins, packs } */
    async claimFantasy(season, round) {
      const { status, claimed, ...fantasy } = await claimFantasy(season, round)
      this.fantasy = fantasy
      this.setStatus(status)
      return claimed
    },

    async loadPredictions() {
      const { status, ...predictions } = await fetchPredictions()
      this.predictions = predictions
      this.setStatus(status)
      return predictions
    },

    async savePrediction(season, round, picks) {
      const { status, ...predictions } = await savePrediction(season, round, picks)
      this.predictions = predictions
      this.setStatus(status)
    },

    /** Récupère les gains d'un pronostic ; renvoie { coins, packs, edition } (edition : carte du catalogue) */
    async claimPrediction(season, round) {
      const { coins, packs, edition, predictions } = await claimPrediction(season, round)
      const { status, ...rest } = predictions
      this.predictions = rest
      this.setStatus(status)
      let card = null
      if (edition) {
        await this.ensureCards([edition.id])
        card = this.addCard(edition)
        this.refreshQuests()
      }
      return { coins, packs, edition: card }
    },

    /** Récompense du jour de la série de connexion : { day, coins, pack, streak, jokers_used } */
    async claimLoginStreak() {
      const { status, ...reward } = await claimLoginStreak()
      this.setStatus(status)
      return reward
    },

    /** Ouvre une case du calendrier de l'avent : { day, coins, packs, special, card } (card : carte du catalogue, ou null) */
    async openAdventDoor(day) {
      const { status, card, ...gift } = await openAdventDoor(day)
      this.setStatus(status)
      const won = card ? this.addCard(card) : null
      this.refreshQuests()
      return { ...gift, card: won }
    },

    /** Ouvre le cadeau du Nouvel An : { coins, packs, special, card } */
    async claimNewYearGift() {
      const { status, card, ...gift } = await claimNewYearGift()
      this.setStatus(status)
      const won = this.addCard(card)
      this.refreshQuests()
      return { ...gift, card: won }
    },

    /** Carte mystère : renvoie les 3 cartes tirées (catalogue) et l'emplacement gagné */
    async openMystery(slot) {
      const { status, cards, card } = await openMysteryCard(slot)
      this.setStatus(status)
      const won = this.addCard(card)
      this.refreshQuests()
      return { cards: cards.map((c, i) => (i === slot ? won : this.byId.get(c.id))), slot }
    },

    async buyGpPack() {
      this.setStatus((await buyGpPack()).status)
    },

    async loadFriends() {
      this.friends = await fetchFriends()
      return this.friends
    },

    /** Ajoute, accepte, refuse ou retire un ami ; renvoie la nouvelle relation */
    async friendAction(action, username) {
      const status =
        action === 'add' ? await sendFriendRequest(username)
        : action === 'accept' ? await respondFriendRequest(username, true)
        : action === 'decline' ? await respondFriendRequest(username, false)
        : await removeFriend(username)
      if (this.friends || action === 'accept' || action === 'decline') await this.loadFriends()
      return status
    },

    /** Exemplaires distribués des cartes numérotées (jauge de la fiche), lisible sans compte */
    async loadSerialCounts() {
      try {
        this.serialCounts = new Map((await fetchSerialCounts()).map((s) => [s.id, { given: s.given, total: s.total }]))
      } catch {
        // Jauge indisponible : la fiche affiche seulement le tirage
      }
    },

    /** Applique les nouveaux nombres d'exemplaires renvoyés par le serveur */
    applyCounts(cards = []) {
      const owned = new Map(this.owned)
      cards.forEach((c) => owned.set(c.id, c.count))
      this.owned = owned
    },

    /** Ajoute une carte obtenue (fabrication, vitesse supérieure) ; renvoie la carte du catalogue */
    addCard(card) {
      const owned = new Map(this.owned)
      owned.set(card.id, (owned.get(card.id) ?? 0) + 1)
      this.owned = owned
      if (card.is_new) this.markObtained([card.id])
      return { ...this.byId.get(card.id), isNew: card.is_new }
    },

    async recycle(cardId, qty = 1) {
      const res = await recycleCard(cardId, qty)
      this.applyCounts(res.cards)
      this.setStatus(res.status)
      this.refreshQuests()
      return res.gained
    },

    async recycleAll(keep = 1, rarities = null) {
      const res = await recycleDuplicates(keep, rarities)
      this.applyCounts(res.cards)
      this.setStatus(res.status)
      this.refreshQuests()
      return res.gained
    },

    async buyPack() {
      this.setStatus((await buyPack()).status)
    },

    async craft(cardId) {
      const res = await craftCard(cardId)
      this.setStatus(res.status)
      this.refreshQuests()
      return this.addCard(res.card)
    },

    async tradeUp(rarity) {
      await this.loadCatalog()
      const res = await tradeUp(rarity)
      this.applyCounts(res.cards)
      this.setStatus(res.status)
      this.refreshQuests()
      return this.addCard(res.card)
    },

    async upgrade(cardId) {
      const res = await upgradeCard(cardId)
      this.applyCounts([res])
      const finishes = new Map(this.finishes)
      finishes.set(cardId, res.finish)
      this.finishes = finishes
      // La finition fait avancer les quêtes : l'état (récompenses en attente) est relu
      this.refreshStatus().catch(() => {})
      this.refreshQuests()
      return res.finish
    },

    /** Palier Chrome (1) ou Or (2) d'un album complété ; renvoie les Pièces gagnées */
    /** Récupère un palier Master set ; renvoie { coins, packs } (packs spéciaux) */
    async claimAlbumTier(albumId, tier) {
      const res = await claimAlbumTier(albumId, tier)
      this.setStatus(res.status)
      const tiers = new Map(this.albumTiers)
      tiers.set(albumId, Math.max(tiers.get(albumId) ?? 0, tier))
      this.albumTiers = tiers
      return { coins: res.reward, packs: res.packs ?? 0 }
    },

    /**
     * Récompense d'un palier Master set (même calcul que public._album_tier_reward) :
     * 15 % de la valeur de recyclage des doublons mis de côté (4 par carte en Chrome, 5 de
     * plus en Or), arrondie à 50, au moins 2 × (Chrome) ou 4 × (Or) la récompense de l'album ;
     * plus 1 (Chrome) ou 3 (Or) packs spéciaux
     */
    tierReward(albumId, tier) {
      const album = this.albums.find((a) => a.id === albumId)
      if (!album) return { coins: 0, packs: 0 }
      const value = album.cards.reduce((n, id) => n + (RARITY_VALUE[this.byId.get(id)?.rarity]?.recycle ?? 0), 0)
      const coins = Math.max(album.reward * 2 * tier, Math.round((0.15 * (tier === 1 ? 4 : 5) * value) / 50) * 50)
      return { coins, packs: tier === 1 ? 1 : 3 }
    },

    /** Titre d'album affiché en lettres d'or : son Master set Or est récupéré */
    isMasterTitle(albumId) {
      return this.titleStyle(albumId) >= 2
    },

    /** Style affiché d'un de mes titres : celui choisi pour mon titre actuel, sinon le meilleur débloqué */
    titleStyle(albumId) {
      const tier = this.albumTiers.get(albumId) ?? 0
      return titleStyleOf(tier, albumId === this.profile?.title ? this.profile?.title_style : null)
    },

    /** Classe du badge de titre : argenté (Set Chrome) ou doré (Master set Or), selon le style choisi */
    titleClass(albumId) {
      return TITLE_STYLE_CLASS[this.titleStyle(albumId)] ?? null
    },

    /** Récupère la récompense d'un album complet ; renvoie les Pièces gagnées */
    async claimAlbum(albumId) {
      const res = await claimAlbum(albumId)
      this.setStatus(res.status)
      this.claimedAlbums = new Set([...this.claimedAlbums, albumId])
      return res.reward
    },

    /**
     * Ouvre un pack (`gp` : pack du week-end de course) ; renvoie les cartes du catalogue,
     * de la moins rare à la plus rare, l'édition vainqueur en dernier.
     * `source` du pack ouvert sur le tableau renvoyé (special, regular, bonus, gp_free, gp).
     */
    async open(gp = false) {
      await this.loadCatalog()
      return this.applyOpening(await openPack(gp))
    },

    /** Pack de bienvenue (une carte de l'écurie `team`, une Épique garantie) */
    async openWelcome(team = null) {
      await this.loadCatalog()
      return this.applyOpening(await openWelcomePack(team))
    },

    /** Cartes d'un pack ouvert : collection, quêtes et ordre de révélation */
    async applyOpening({ cards, status, source }) {
      await this.ensureCards(cards.map((c) => c.id))
      this.setStatus(status)
      this.refreshQuests()
      const owned = new Map(this.owned)
      const drawn = cards.map((c) => {
        owned.set(c.id, (owned.get(c.id) ?? 0) + 1)
        return { ...this.byId.get(c.id), isNew: c.is_new, circuitCard: c.circuit, serial: c.serial ?? undefined }
      })
      this.owned = owned
      // Vitrail numéroté : son numéro rejoint la collection, la jauge est relue
      const numbered = cards.filter((c) => c.serial)
      if (numbered.length) {
        const serials = new Map(this.serials)
        numbered.forEach((c) => serials.set(c.id, [...(serials.get(c.id) ?? []), c.serial].sort((a, b) => a - b)))
        this.serials = serials
        this.loadSerialCounts()
      }
      this.markObtained(cards.filter((c) => c.is_new).map((c) => c.id))
      // Suspense : la carte la plus rare est révélée en dernier, l'édition vainqueur tout à la fin
      const rank = (c) => (c.edition ? 99 : RARITY_RANK[c.rarity])
      return Object.assign(drawn.sort((a, b) => rank(a) - rank(b)), { source })
    },
  },
})
