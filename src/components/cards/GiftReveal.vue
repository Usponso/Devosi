<template>
  <div class="gift-reveal" role="dialog" aria-modal="true" :aria-label="title" @click.self="close">
    <div class="box">
      <div class="eyebrow">{{ title }}</div>
      <button class="flip" :aria-label="flipped ? card.name : $t('atelier.flip')" @click="flipped = true">
        <F1Card :card="card" thick :zoomable="false" :face-down="!flipped" :is-new="flipped && card.isNew" />
      </button>
      <p class="muted">{{ flipped ? text || (card.isNew ? $t('atelier.newCard') : $t('atelier.duplicate')) : $t('packs.tapFlip') }}</p>
      <button v-if="flipped" class="btn" @click="close">{{ $t('packs.continue') }}</button>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import F1Card from './F1Card.vue'

/** Cadeau avec une carte (calendrier de l'avent, Nouvel An) : la carte arrive face cachée, à retourner */
defineProps({
  title: { type: String, required: true },
  card: { type: Object, required: true },
  /** Reste du cadeau : « +3 packs · +1 pack spécial » */
  text: { type: String, default: '' },
})
const emit = defineEmits(['close'])
const flipped = ref(false)
const close = () => flipped.value && emit('close')
</script>

<style scoped>
.gift-reveal {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgb(5 8 18 / 0.9);
}

.box { display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center; }
.flip { width: min(270px, 70vw); padding: 0; border: 0; background: none; cursor: pointer; animation: pop 0.6s var(--ease) both; }

@keyframes pop { from { opacity: 0; transform: scale(0.5) translateY(40px); } }

@media (prefers-reduced-motion: reduce) {
  .flip { animation: none; }
}
</style>
