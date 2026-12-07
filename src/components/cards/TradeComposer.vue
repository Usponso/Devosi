<template>
  <section class="composer card">
    <div class="cp-head">
      <div class="cp-who">
        <Icon name="swap" :size="20" />
        <div>
          <h2 class="title-md">{{ $t('composer.title', { user: friend }) }}</h2>
          <p class="muted small">{{ $t('composer.intro') }}</p>
        </div>
      </div>
      <button class="link-arrow" @click="$emit('close')">{{ $t('common.cancel') }}</button>
    </div>

    <p v-if="loadError" class="error small">{{ loadError }}</p>

    <div class="sides">
      <!-- Ce que je donne -->
      <div class="side">
        <div class="side-head">
          <span class="side-title">{{ $t('composer.give') }}</span>
          <span class="muted small mono">{{ give.length }} / {{ MAX }}</span>
        </div>
        <div class="picked">
          <button v-for="c in giveCards" :key="c.id" class="picked-card" :aria-label="$t('composer.remove', { name: c.name })" @click="toggle(give, c.id)">
            <F1Card :card="c" :serial="mySerial(c.id)" :interactive="false" :zoomable="false" />
            <span class="remove"><Icon name="x" :size="12" /></span>
          </button>
          <span v-for="i in MAX - give.length" :key="`g${i}`" class="slot"></span>
        </div>
        <p v-if="lastCopies.length" class="warn small">
          <Icon name="star" :size="13" /> {{ $t('composer.lastCopy', { names: lastCopies.map((c) => c.name).join(', ') }) }}
        </p>
        <!-- Ce qui intéresse l'ami : les cartes qu'il n'a pas -->
        <label v-if="theirCards" class="lack-toggle small">
          <input v-model="onlyTheyLack" type="checkbox" />
          {{ $t('composer.onlyTheyLack', { n: theyLackCount }) }}
        </label>
        <CardPicker v-model:query="myQuery" v-model:type="myType" :cards="myPool" :selected="give" :limit="myLimit" :note="$t('composer.myNote')" :serial-of="mySerial" @pick="(id) => toggle(give, id)" @more="myLimit += 40">
          <template #badge="{ card }">
            <span class="count mono" :class="{ serials: card.printRun && col.serials.get(card.id)?.length > 1 }">{{ copiesLabel(card, col.owned.get(card.id), col.serials.get(card.id)) }}</span>
            <span v-if="theyLack(card.id)" class="count new lack">{{ $t('composer.theyLack') }}</span>
          </template>
        </CardPicker>
      </div>

      <!-- Ce que je demande -->
      <div class="side">
        <div class="side-head">
          <span class="side-title">{{ $t('composer.ask') }}</span>
          <span class="muted small mono">{{ take.length }} / {{ MAX }}</span>
        </div>
        <div class="picked">
          <button v-for="c in takeCards" :key="c.id" class="picked-card" :aria-label="$t('composer.remove', { name: c.name })" @click="toggle(take, c.id)">
            <F1Card :card="c" :serial="theirSerial(c.id)" :interactive="false" :zoomable="false" />
            <span class="remove"><Icon name="x" :size="12" /></span>
          </button>
          <span v-for="i in MAX - take.length" :key="`t${i}`" class="slot"></span>
        </div>
        <p v-if="!theirCards" class="muted small">{{ $t('composer.loadingTheirs') }}</p>
        <CardPicker v-else v-model:query="theirQuery" v-model:type="theirType" :cards="theirPool" :selected="take" :limit="theirLimit" :note="$t('composer.theirNote')" :serial-of="theirSerial" @pick="(id) => toggle(take, id)" @more="theirLimit += 40">
          <template #badge="{ card }">
            <span class="count mono" :class="{ single: theirCount.get(card.id) === 1, serials: card.printRun && theirSerials.get(card.id)?.length > 1 }">{{ copiesLabel(card, theirCount.get(card.id), theirSerials.get(card.id)) }}</span>
            <span v-if="!col.owned.has(card.id)" class="count new">{{ $t('composer.missing') }}</span>
          </template>
        </CardPicker>
        <p v-if="theirLastCopies.length" class="warn small">
          <Icon name="star" :size="13" /> {{ $t('composer.theirLast', { names: theirLastCopies.map((c) => c.name).join(', ') }) }}
        </p>
        <p class="muted small">{{ $t('composer.rules') }}</p>
      </div>
    </div>

    <!-- Équilibre : même règle que le serveur (aucun côté ne vaut plus du double de l'autre) -->
    <div v-if="give.length && take.length" class="balance" :class="{ bad: !balanced }">
      <div class="balance-row">
        <span><i18n-t keypath="composer.giveValue" :plural="giveValue" scope="global"><template #n><b class="mono">{{ giveValue }}</b></template></i18n-t></span>
        <span class="balance-bar" aria-hidden="true">
          <span class="bar-give" :style="{ width: `${(giveValue / (giveValue + takeValue)) * 100}%` }"></span>
          <span class="bar-take"></span>
        </span>
        <span><i18n-t keypath="composer.takeValue" :plural="takeValue" scope="global"><template #n><b class="mono">{{ takeValue }}</b></template></i18n-t></span>
      </div>
      <p class="small">
        <template v-if="balanced">{{ $t('composer.balanced') }}</template>
        <template v-else>
          {{ $t('composer.unbalanced') }}
          {{ giveValue < takeValue ? $t('composer.addMore', { n: Math.ceil(takeValue / 2) - giveValue }) : $t('composer.askMore', { n: Math.ceil(giveValue / 2) - takeValue }) }}
        </template>
      </p>
    </div>

    <div class="cp-foot">
      <span class="muted small">
        <template v-if="col.trades">{{ $t('composer.pending', { n: col.trades.pending_sent, max: col.trades.max_pending }, col.trades.pending_sent) }}</template>
      </span>
      <button class="btn" :disabled="sending || !give.length || !take.length || !balanced" @click="send">
        <Icon name="swap" :size="16" /> {{ sending ? $t('composer.sending') : $t('composer.send') }}
      </button>
    </div>
    <p v-if="message" class="small" :class="messageError ? 'error' : 'success'">{{ message }}</p>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import Icon from '@/components/Icon.vue'
import F1Card from '@/components/cards/F1Card.vue'
import CardPicker from '@/components/cards/CardPicker.vue'
import { RARITY_RANK, RARITY_VALUE, useCollectionStore } from '@/stores/collectionStore'
import { fetchFriendCards } from '@/services/collection'
import { economyMessage, serialList } from '@/utils/cards'

/** Proposition d'échange à un ami : cartes données et demandées */
const props = defineProps({ friend: { type: String, required: true } })
const emit = defineEmits(['close', 'sent'])

const MAX = 5
const col = useCollectionStore()

const give = ref([])
const take = ref([])
const giveCards = computed(() => give.value.map((id) => col.byId.get(id)).filter(Boolean))
const takeCards = computed(() => take.value.map((id) => col.byId.get(id)).filter(Boolean))
const lastCopies = computed(() => giveCards.value.filter((c) => col.owned.get(c.id) === 1))

/**
 * Valeur d'un côté de l'échange (même calcul que public._trade_card_value) : points de rareté
 * (1, 3, 10, 25, 100), 150 pour un vitrail numéroté et 300 pour la Rosace (5 exemplaires)
 */
const cardValue = (c) => (c.printRun ? (c.printRun <= 5 ? 300 : 150) : RARITY_VALUE[c.rarity]?.points ?? 0)
const value = (cards) => cards.reduce((n, c) => n + cardValue(c), 0)
const giveValue = computed(() => value(giveCards.value))
const takeValue = computed(() => value(takeCards.value))
const balanced = computed(() => Math.max(giveValue.value, takeValue.value) <= 2 * Math.min(giveValue.value, takeValue.value))

/** Ajoute ou retire une carte (`list` : le tableau give ou take, déjà déballé par le gabarit) */
function toggle(list, id) {
  const i = list.indexOf(id)
  if (i >= 0) list.splice(i, 1)
  else if (list.length < MAX) list.push(id)
}

// Ma collection : celles qui manquent à l'ami d'abord, puis mes doublons, puis les plus rares
// (jamais d'édition) ; filtre possible sur ses seuls manques
const myQuery = ref('')
const myType = ref('all')
const myLimit = ref(40)
const onlyTheyLack = ref(false)
/** L'ami n'a pas cette carte (faux tant que sa collection n'est pas chargée) */
const theyLack = (id) => Boolean(theirCards.value) && !theirCount.value.has(id)
const myPool = computed(() =>
  col.cards
    .filter((c) => !c.edition && col.owned.has(c.id) && (!onlyTheyLack.value || theyLack(c.id)))
    .sort(
      (a, b) =>
        theyLack(b.id) - theyLack(a.id) ||
        col.owned.get(b.id) - col.owned.get(a.id) ||
        RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity],
    ),
)
const theyLackCount = computed(() => col.cards.filter((c) => !c.edition && col.owned.has(c.id) && theyLack(c.id)).length)

// Sa collection : celles qui me manquent d'abord, puis ses doublons (plus faciles à obtenir), puis les plus rares
const theirCards = ref(null)
const theirQuery = ref('')
const theirType = ref('all')
const theirLimit = ref(40)
const loadError = ref('')
/** Nombre d'exemplaires de chaque carte chez l'ami */
const theirCount = computed(() => new Map((theirCards.value ?? []).map((row) => [row.id, row.count])))
const theirSerials = computed(() => new Map((theirCards.value ?? []).map((row) => [row.id, row.serials])))
// Carte numérotée : on montre le numéro qui partirait, le plus élevé du donneur (0 : inconnu)
const mySerial = (id) => col.serials.get(id)?.at(-1) ?? 0
const theirSerial = (id) => theirSerials.value.get(id)?.at(-1) ?? 0
/** « ×2 », ou les numéros possédés (« n° 07, 19 ») quand il y a plusieurs exemplaires numérotés */
const copiesLabel = (card, count, serials) => (card.printRun && serials?.length > 1 ? serialList(serials, card.printRun) : `×${count}`)
const theirPool = computed(() =>
  (theirCards.value ?? [])
    .map((row) => col.byId.get(row.id))
    .filter((c) => c && !c.edition)
    .sort(
      (a, b) =>
        col.owned.has(a.id) - col.owned.has(b.id) ||
        theirCount.value.get(b.id) - theirCount.value.get(a.id) ||
        RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity],
    ),
)
const theirLastCopies = computed(() => takeCards.value.filter((c) => theirCount.value.get(c.id) === 1))

watch(
  () => props.friend,
  async (name) => {
    give.value = []
    take.value = []
    theirCards.value = null
    loadError.value = ''
    try {
      await col.loadCatalog()
      theirCards.value = await fetchFriendCards(name)
    } catch (err) {
      loadError.value = economyMessage(err)
      theirCards.value = []
    }
  },
  { immediate: true },
)

const sending = ref(false)
const message = ref('')
const messageError = ref(false)

async function send() {
  sending.value = true
  message.value = ''
  messageError.value = false
  try {
    await col.proposeTrade(props.friend, [...give.value], [...take.value])
    emit('sent')
  } catch (err) {
    messageError.value = true
    message.value = economyMessage(err)
  } finally {
    sending.value = false
  }
}
</script>

<style scoped>
.composer { display: flex; flex-direction: column; gap: 16px; padding: 20px 22px; }

.balance { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border-radius: 12px; background: var(--surface-2); border: 1px solid var(--line); }
.balance.bad { border-color: color-mix(in srgb, var(--danger) 60%, transparent); }
.balance p { margin: 0; color: var(--success); }
.balance.bad p { color: var(--danger); }
.balance-row { display: flex; align-items: center; gap: 12px; font-size: 14px; flex-wrap: wrap; }
.balance-bar { flex: 1; min-width: 80px; display: flex; height: 8px; border-radius: 99px; overflow: hidden; background: var(--line); }
.bar-give { flex: none; height: 100%; background: var(--accent); transition: width 0.3s var(--ease); }
.bar-take { flex: 1; height: 100%; background: #e8c15a; }

.cp-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.cp-who { display: flex; align-items: center; gap: 12px; }
.cp-who > .icon { color: var(--accent); flex-shrink: 0; }
.cp-who .title-md { margin: 0; }
.cp-who p { margin: 2px 0 0; }

.sides {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
  gap: 16px;
  align-items: start;
}

.side {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 14px;
  border-radius: 12px;
  background: var(--surface-2);
  border: 1px solid var(--line);
}

.side-head { display: flex; justify-content: space-between; align-items: baseline; }
.side-title { font-weight: 800; }

.picked { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }

.picked-card {
  position: relative;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
}

.remove {
  position: absolute;
  top: -5px;
  right: -5px;
  z-index: 2;
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--text);
  background: var(--surface-3);
  border: 1px solid var(--line-strong);
}

.picked-card:hover .remove { background: var(--danger); color: #fff; }

.slot { aspect-ratio: 5 / 7; border-radius: 6px; border: 1.5px dashed var(--line-strong); }

.warn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 4px 10px;
  border-radius: 8px;
  color: #ffd65a;
  background: rgb(232 193 90 / 0.12);
}

.count {
  position: absolute;
  top: 3px;
  left: 3px;
  z-index: 2;
  padding: 0 5px;
  border-radius: 99px;
  font-size: 10px;
  font-weight: 700;
  color: #fff;
  background: rgb(0 0 0 / 0.7);
}

/* Numéros possédés : sous le numéro imprimé sur la carte, pour ne pas le cacher */
.count.serials { top: 22px; max-width: calc(100% - 6px); border-radius: 8px; text-align: left; }
.count.new { top: auto; bottom: 3px; background: var(--accent); color: var(--on-accent); }
/* Exemplaire unique chez l'ami : moins susceptible d'être échangé */
.count.single { color: rgba(255, 255, 255, 0.6); }
/* Carte qui manque à l'ami : vert, pour la repérer d'un coup d'œil */
.count.lack { background: var(--success, #3ecf8e); color: #06130c; }

.lack-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 4px 0 8px;
  cursor: pointer;
}

.cp-foot { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
.btn:disabled { opacity: 0.55; cursor: default; }
.small { font-size: 13px; }
.error { color: var(--danger); margin: 0; }
.success { color: var(--success); margin: 0; }

@media (max-width: 640px) {
  .composer { padding: 16px; }
}
</style>
