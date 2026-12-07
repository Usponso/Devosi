/**
 * Collection de cartes : session anonyme Supabase et appels aux fonctions serveur.
 * L'ouverture des packs et le décompte des packs disponibles sont entièrement
 * calculés côté base de données (voir supabase/migrations).
 */
import { supabase } from '@/lib/supabase'

export const isCollectionConfigured = Boolean(supabase)

let sessionPromise = null

async function resolveSession() {
  const { data } = await supabase.auth.getSession()
  if (data.session) {
    // La session stockée peut viser un compte qui n'existe plus (supprimé, invité nettoyé)
    const { data: check, error } = await supabase.auth.getUser()
    if (!error && check.user) return check.user
    await supabase.auth.signOut({ scope: 'local' })
  }
  const { data: signIn, error } = await supabase.auth.signInAnonymously()
  if (error) throw error
  return signIn.user
}

/**
 * Session valide : celle du navigateur si son compte existe toujours, sinon une
 * nouvelle session invité (aucun compte à créer). Partagée entre les appels
 * simultanés pour ne pas créer plusieurs invités au chargement de la page.
 */
export function ensureSession() {
  if (!supabase) return Promise.reject(new Error('Supabase non configuré'))
  sessionPromise ??= resolveSession().catch((err) => {
    sessionPromise = null
    throw err
  })
  return sessionPromise
}

/** À appeler après une connexion / déconnexion : la session sera revérifiée */
export function resetSession() {
  sessionPromise = null
}

/** { available, max, next_at, pity_left, packs_opened, server_now } */
export async function fetchPackStatus() {
  await ensureSession()
  const { data, error } = await supabase.rpc('pack_status')
  if (error) throw error
  return data
}

/**
 * Réserve de packs sans créer de session : null si le visiteur n'a jamais ouvert
 * l'onglet Cartes (pas de compte invité créé juste pour afficher l'accueil).
 */
export async function peekPackStatus() {
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  if (!data.session) return null
  return fetchPackStatus()
}

/**
 * { cards: [{ id, rarity, is_new, edition, circuit }], source, circuit, status } — erreur
 * `NO_PACK` si aucun pack. `source` : special (Épique garantie), regular (réserve
 * rechargée), bonus, ou pour un pack GP (`gp`) gp_free (offert du jour) et gp (acheté).
 * `edition` : { season, round, name } si la carte est l'édition vainqueur.
 */
export async function openPack(gp = false) {
  await ensureSession()
  const { data, error } = await supabase.rpc('open_pack', { p_gp: gp })
  if (error) throw toError(error)
  return data
}

/** Pack de bienvenue (une fois) : même réponse qu'openPack, `source` welcome — erreur `WELCOME_OPENED` */
export async function openWelcomePack(team = null) {
  await ensureSession()
  const { data, error } = await supabase.rpc('open_welcome_pack', { p_team: team })
  if (error) throw toError(error)
  return data
}

// ---------------------------------------------------------------------------
// Compte : code à 6 chiffres envoyé par email (sans mot de passe)
// ---------------------------------------------------------------------------

/** Erreur Supabase → Error avec un code applicatif (hint SQL ou code auth) */
function toError(error) {
  const err = new Error(error.message)
  err.code = error.hint || error.code
  return err
}

export async function currentUser() {
  if (!supabase) return null
  const { data } = await supabase.auth.getUser()
  return data.user
}

/** Relie la session invité à un email : la collection est conservée telle quelle */
export async function linkEmail(email) {
  const { error } = await supabase.auth.updateUser({ email })
  if (error) throw toError(error)
}

export async function verifyLinkCode(email, token) {
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email_change' })
  if (error) throw toError(error)
  // Nouveau jeton : le compte n'est plus marqué anonyme côté serveur
  await supabase.auth.refreshSession()
}

/** Connexion à un compte existant (autre appareil) */
export async function sendLoginCode(email) {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
  if (error) throw toError(error)
}

export async function verifyLoginCode(email, token) {
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
  if (error) throw toError(error)
}

/**
 * Langue du joueur côté serveur : notifications push (profiles.lang) et emails de connexion
 * (métadonnée `lang` du compte, lue par les modèles d'email Supabase)
 */
export async function saveLanguage(lang) {
  await rpc('set_lang', { p_lang: lang })
  const { error } = await supabase.auth.updateUser({ data: { lang } })
  if (error) throw toError(error)
}

export async function signOut() {
  await supabase.auth.signOut()
}

export function onAuthChange(callback) {
  if (!supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange((event, session) => callback(event, session))
  return () => data.subscription.unsubscribe()
}

// ---------------------------------------------------------------------------
// Profil, vitrine et joueurs
// ---------------------------------------------------------------------------

async function rpc(name, params) {
  if (!supabase) throw new Error('Supabase non configuré')
  const { data, error } = await supabase.rpc(name, params)
  if (error) throw toError(error)
  return data
}

/** { username, showcase, avatar, title, team, permanent, requests } */
export async function fetchMyProfile() {
  await ensureSession()
  return rpc('my_profile')
}

export const saveUsername = (username) => rpc('set_username', { p_username: username })
export const saveShowcase = (cardIds) => rpc('set_showcase', { p_cards: cardIds })
/** Avatar (carte possédée), titre (album complété) et écurie : null pour retirer */
export const saveAvatar = (cardId) => rpc('set_avatar', { p_card: cardId })
export const saveTitle = (albumId) => rpc('set_title', { p_album: albumId })
/** Style du titre : 0 normal, 1 argenté, 2 or, null le meilleur débloqué — erreur `TITLE_STYLE_LOCKED` */
export const saveTitleStyle = (style) => rpc('set_title_style', { p_style: style })
export const saveTeam = (teamId) => rpc('set_team', { p_team: teamId })

/**
 * Classement (recherche par début de pseudo), général ou entre amis :
 * [{ rank, username, owned, score, showcase, avatar, avatar_finish, title, team }]
 */
export function fetchLeaderboard(query = '', offset = 0, limit = 50, friends = false) {
  return rpc('leaderboard', { p_query: query || null, p_limit: limit, p_offset: offset, p_friends: friends })
}

// ---------------------------------------------------------------------------
// Amis : chaque fonction renvoie la nouvelle relation (friends, outgoing, none)
// ---------------------------------------------------------------------------

/** { friends: [joueur], incoming: [joueur], outgoing: [joueur] } */
export async function fetchFriends() {
  await ensureSession()
  return rpc('my_friends')
}

export const sendFriendRequest = (username) => rpc('send_friend_request', { p_username: username })
export const respondFriendRequest = (username, accept) =>
  rpc('respond_friend_request', { p_username: username, p_accept: accept })
export const removeFriend = (username) => rpc('remove_friend', { p_username: username })

/** Profil public, ou null si le pseudo n'existe pas */
export function fetchPlayer(username) {
  return rpc('get_player', { p_username: username })
}

/**
 * Cartes possédées : { owned: Map(card_id → count), finishes: Map(card_id → 1 Chrome | 2 Or),
 * obtained: Map(card_id → date de la première obtention, en ms) }
 */
export async function fetchMyCards() {
  await ensureSession()
  const owned = new Map()
  const finishes = new Map()
  const obtained = new Map()
  // Pagination (PostgREST renvoie 1000 lignes max par requête)
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('user_cards')
      .select('card_id, count, finish, first_obtained_at')
      .range(from, from + 999)
    if (error) throw error
    data.forEach((row) => {
      owned.set(row.card_id, row.count)
      if (row.finish) finishes.set(row.card_id, row.finish)
      obtained.set(row.card_id, new Date(row.first_obtained_at).getTime())
    })
    if (data.length < 1000) break
  }
  return { owned, finishes, obtained }
}

/** Numéros des vitraux possédés : Map(card_id → [numéros, du plus petit au plus grand]) */
export async function fetchMySerials() {
  await ensureSession()
  const { data, error } = await supabase.from('card_serials').select('card_id, serial').order('serial')
  if (error) throw error
  const serials = new Map()
  data.forEach((row) => serials.set(row.card_id, [...(serials.get(row.card_id) ?? []), row.serial]))
  return serials
}

/** Exemplaires distribués de chaque carte numérotée : [{ id, given, total }] (lisible sans compte) */
export async function fetchSerialCounts() {
  if (!supabase) return []
  const { data, error } = await supabase.rpc('serial_counts')
  if (error) throw error
  return data ?? []
}

// ---------------------------------------------------------------------------
// Doublons : recyclage, boutique, atelier, vitesse supérieure, finitions.
// Les réponses contiennent `cards: [{ id, count }]` (nouveaux nombres d'exemplaires) et `status`.
// ---------------------------------------------------------------------------

export const recycleCard = (cardId, qty = 1) => rpc('recycle_card', { p_card: cardId, p_qty: qty })
export const recycleDuplicates = (keep = 1, rarities = null) =>
  rpc('recycle_duplicates', { p_keep: keep, p_rarities: rarities })
export const buyPack = () => rpc('buy_pack')
/** { card: { id, rarity, is_new }, status } */
export const craftCard = (cardId) => rpc('craft_card', { p_card: cardId })
/** { card: { id, rarity, is_new }, cards, status } */
export const tradeUp = (rarity) => rpc('trade_up', { p_rarity: rarity })
/** { id, count, finish } */
export const upgradeCard = (cardId) => rpc('upgrade_card', { p_card: cardId })

// ---------------------------------------------------------------------------
// Quêtes du jour : { day, resets_at, reroll_available, streak, bonus_claimed, quests, status }
// ---------------------------------------------------------------------------

export async function fetchQuests() {
  await ensureSession()
  return rpc('my_quests')
}

/** Même réponse, avec `reward` ({ coins, packs }) et `bonus` (4 quêtes terminées, ou null) */
export const claimQuest = (slot) => rpc('claim_quest', { p_slot: slot })
export const rerollQuest = (slot) => rpc('reroll_quest', { p_slot: slot })

/** Code promo : { coins, packs, status } ou { error } (CODE_INVALID, CODE_EXPIRED…) */
export const redeemCode = (code) => rpc('redeem_code', { p_code: code })

/** Cartes d'édition vainqueur : [{ id, base, season, round, name }] (lisible sans session) */
/**
 * Bandeau « En direct » : tirages marquants des dernières 24 h, [{ username, card, at }].
 * Lisible sans compte : ne crée jamais de session invité.
 */
export async function fetchLiveTicker() {
  if (!supabase) return []
  const { data, error } = await supabase.rpc('live_ticker')
  if (error) throw error
  return data ?? []
}

/** Apparaître (ou non) dans le bandeau « En direct » ; renvoie le profil */
export const saveShowInTicker = (show) => rpc('set_show_in_ticker', { p_show: show })

export async function fetchEditionCards() {
  if (!supabase) return []
  const { data, error } = await supabase.rpc('edition_cards')
  if (error) throw error
  return data ?? []
}

/** Pack du week-end de course, sans limite d'achats : { status } — erreurs `NO_WEEKEND`, `NOT_ENOUGH_COINS` */
export const buyGpPack = () => rpc('buy_gp_pack')

/** Série de connexion : { day, coins, pack, streak, jokers_used, status } — erreur `ALREADY_CLAIMED` */
export const claimLoginStreak = () => rpc('claim_login_streak')
/** Cadeau du Nouvel An : { coins, packs, special, card, status } — erreurs `NO_GIFT`, `NEW_YEAR_OPENED` */
export const claimNewYearGift = () => rpc('claim_new_year_gift')
/** Case du calendrier de l'avent : { day, coins, packs, special, card, status } — erreurs `DOOR_CLOSED`, `GIFT_OPENED` */
export const openAdventDoor = (day) => rpc('open_advent_door', { p_day: day })
/** Carte mystère du jour (emplacement 0 à 2) : { cards, slot, card, status } — erreur `ALREADY_CLAIMED` */
export const openMysteryCard = (slot) => rpc('open_mystery_card', { p_slot: slot })

// ---------------------------------------------------------------------------
// Pronostics : { season, next, history, total, rank, players, status }
// ---------------------------------------------------------------------------

export async function fetchPredictions() {
  await ensureSession()
  return rpc('my_predictions')
}

/** Erreurs `PREDICTION_CLOSED`, `PREDICTION_INVALID`, `PREDICTION_DUPLICATE` */
export const savePrediction = (season, round, { p1, p2, p3, pole }) =>
  rpc('save_prediction', { p_season: season, p_round: round, p_p1: p1, p_p2: p2, p_p3: p3, p_pole: pole })

/** { coins, packs, edition, predictions } */
export const claimPrediction = (season, round) => rpc('claim_prediction', { p_season: season, p_round: round })

/** [{ rank, username, points, races, perfect, avatar, avatar_finish, title, team, is_me }] */
export const fetchPredictionLeaderboard = (season = null, friends = false, offset = 0, limit = 50) =>
  rpc('prediction_leaderboard', { p_season: season, p_friends: friends, p_limit: limit, p_offset: offset })

// ---------------------------------------------------------------------------
// Écurie du week-end : { season, next, history, total, rank, players, status }
// ---------------------------------------------------------------------------

export async function fetchFantasy() {
  await ensureSession()
  return rpc('my_fantasy')
}

/** Mon écurie pour une course : 2 pilotes (dont le capitaine, 1 ou 2), 1 écurie, 1 Légende */
export const saveLineup = (season, round, { driver1, driver2, captain, team, legend }) =>
  rpc('save_lineup', { p_season: season, p_round: round, p_driver1: driver1, p_driver2: driver2, p_captain: captain, p_team: team, p_legend: legend })

/** Même réponse que fetchFantasy, avec `claimed` ({ coins, packs }) */
export const claimFantasy = (season, round) => rpc('claim_fantasy', { p_season: season, p_round: round })

/** Classement d'une course (`round`) ou de la saison (round null), général ou entre amis */
export const fetchFantasyLeaderboard = (season = null, round = null, friends = false, limit = 50) =>
  rpc('fantasy_leaderboard', { p_season: season, p_round: round, p_friends: friends, p_limit: limit })

// ---------------------------------------------------------------------------
// Succès : { achievements: [{ id, family, tier, title, description, kind, param, progress,
// target, coins, unlocked, claimed_at }], badges: [id], status }
// ---------------------------------------------------------------------------

export async function fetchAchievements() {
  await ensureSession()
  return rpc('my_achievements')
}

/** Même réponse, avec `coins` gagnées — erreurs `ACHIEVEMENT_LOCKED`, `ACHIEVEMENT_CLAIMED` */
export const claimAchievement = (id) => rpc('claim_achievement', { p_id: id })
/** Profil complet : { coins, profile, status } — erreurs `PROFILE_INCOMPLETE`, `PROFILE_REWARDED` */
export const claimProfileReward = () => rpc('claim_profile_reward')
/** Badges du profil public (3 succès débloqués au maximum) */
export const saveBadges = (ids) => rpc('set_badges', { p_ids: ids })

// ---------------------------------------------------------------------------
// Échanges entre amis : { trades: [{ id, direction, other, give, take, status, … }],
// pending_sent, max_pending, today, daily }
// ---------------------------------------------------------------------------

export async function fetchTrades() {
  await ensureSession()
  return rpc('my_trades')
}

/** Cartes d'un ami (hors éditions) : [{ id, count, serials }] (serials : numéros des cartes numérotées) */
export const fetchFriendCards = (username) => rpc('friend_cards', { p_username: username })
export const proposeTrade = (username, give, take) =>
  rpc('propose_trade', { p_username: username, p_give: give, p_take: take })
/** Même réponse que fetchTrades ; `error` (TRADE_INVALID) si une carte n'est plus disponible */
export const respondTrade = (id, accept) => rpc('respond_trade', { p_id: id, p_accept: accept })
export const cancelTrade = (id) => rpc('cancel_trade', { p_id: id })

/** Albums dont la récompense a été récupérée : Set(album_id) */
export async function fetchMyAlbums() {
  await ensureSession()
  const { data, error } = await supabase.from('user_albums').select('album_id')
  if (error) throw error
  return new Set(data.map((row) => row.album_id))
}

/** { reward, status } — erreurs `ALBUM_INCOMPLETE`, `ALBUM_CLAIMED` */
export const claimAlbum = (albumId) => rpc('claim_album', { p_album: albumId })

/** Paliers d'album récupérés (Master set) : Map(album_id → palier le plus haut, 1 Chrome ou 2 Or) */
export async function fetchMyAlbumTiers() {
  await ensureSession()
  const { data, error } = await supabase.from('user_album_tiers').select('album_id, tier')
  if (error) throw error
  const tiers = new Map()
  data.forEach((row) => tiers.set(row.album_id, Math.max(tiers.get(row.album_id) ?? 0, row.tier)))
  return tiers
}

/** Palier 1 (Chrome) ou 2 (Or) d'un album complété : { reward, status } — erreurs `MASTER_INCOMPLETE`, `ALBUM_CLAIMED` */
export const claimAlbumTier = (albumId, tier) => rpc('claim_album_tier', { p_album: albumId, p_tier: tier })
