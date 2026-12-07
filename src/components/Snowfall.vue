<template>
  <div class="snow" aria-hidden="true"><i v-for="(f, i) in flakes" :key="i" :style="f"></i></div>
</template>

<script setup>
/** Neige légère par-dessus la page (décor de Noël) ; masquée si les animations sont réduites */
const flakes = Array.from({ length: 28 }, () => {
  const size = 2 + Math.random() * 4
  const duration = 9 + Math.random() * 10
  return {
    left: `${Math.random() * 100}%`,
    width: `${size}px`,
    height: `${size}px`,
    opacity: 0.25 + Math.random() * 0.45,
    animationDuration: `${duration}s`,
    animationDelay: `${-Math.random() * duration}s`,
    '--drift': `${Math.round(Math.random() * 80 - 40)}px`,
  }
})
</script>

<style scoped>
.snow { position: fixed; inset: 0; z-index: 40; overflow: hidden; pointer-events: none; }
.snow i { position: absolute; top: -10px; border-radius: 50%; background: #fff; animation: fall linear infinite; }

@keyframes fall { to { transform: translate(var(--drift), 102vh); } }

@media (prefers-reduced-motion: reduce) {
  .snow { display: none; }
}
</style>
