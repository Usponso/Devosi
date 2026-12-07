<template>
  <div class="party" aria-hidden="true">
    <canvas ref="canvas"></canvas>
    <i v-for="(c, i) in confetti" :key="i" :style="c"></i>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useHolidays } from '@/composables/useHolidays'

/**
 * Décor du Nouvel An : confettis dorés et feux d'artifice discrets par-dessus la page, avec un
 * bouquet à minuit pile. Masqué si les animations sont réduites.
 */
const COLORS = ['#ffd65a', '#fff3c4', '#e8c15a', '#ff6b5a', '#7fc4ff', '#ffffff']
const confetti = Array.from({ length: 22 }, (_, i) => {
  const duration = 10 + Math.random() * 10
  return {
    left: `${Math.random() * 100}%`,
    width: `${4 + Math.random() * 3}px`,
    height: `${7 + Math.random() * 5}px`,
    background: ['#e8c15a', '#fff3c4', '#c8962c', '#d9dde3'][i % 4],
    animationDuration: `${duration}s`,
    animationDelay: `${-Math.random() * duration}s`,
    '--drift': `${Math.round(Math.random() * 120 - 60)}px`,
  }
})

const { justStruck } = useHolidays()
const canvas = ref(null)
let ctx = null
let sparks = []
let frame = 0
let last = 0
const timers = new Set()

function later(fn, ms) {
  const id = setTimeout(() => {
    timers.delete(id)
    fn()
  }, ms)
  timers.add(id)
}

function resize() {
  canvas.value.width = window.innerWidth
  canvas.value.height = window.innerHeight
}

function burst(power = 1) {
  if (document.hidden) return
  const x = canvas.value.width * (0.1 + Math.random() * 0.8)
  const y = canvas.value.height * (0.12 + Math.random() * 0.35)
  const color = COLORS[Math.floor(Math.random() * COLORS.length)]
  const n = 90
  const speed = (70 + Math.random() * 60) * power
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    // Une couronne extérieure et un cœur plus lent
    const v = speed * (i % 3 ? 0.8 + Math.random() * 0.3 : 0.25 + Math.random() * 0.4)
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: 0.55 + Math.random() * 0.3, color, alpha: Math.min(1, 0.6 * power) })
  }
  if (!frame) {
    last = performance.now()
    frame = requestAnimationFrame(draw)
  }
}

/** Dessine les étincelles ; s'arrête quand il n'y en a plus, jusqu'à la prochaine fusée */
function draw(t) {
  const dt = Math.min(0.05, (t - last) / 1000)
  last = t
  ctx.clearRect(0, 0, canvas.value.width, canvas.value.height)
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  sparks = sparks.filter((s) => (s.life -= s.fade * dt) > 0)
  for (const s of sparks) {
    s.vx *= 1 - 0.9 * dt
    s.vy = s.vy * (1 - 0.9 * dt) + 38 * dt
    s.x += s.vx * dt
    s.y += s.vy * dt
    ctx.globalAlpha = s.life * s.alpha
    ctx.strokeStyle = s.color
    ctx.beginPath()
    ctx.moveTo(s.x, s.y)
    ctx.lineTo(s.x - s.vx * 0.22, s.y - s.vy * 0.22)
    ctx.stroke()
    // Tête de l'étincelle, plus claire
    ctx.fillStyle = '#fffbe8'
    ctx.fillRect(s.x - 1.2, s.y - 1.2, 2.4, 2.4)
  }
  frame = sparks.length ? requestAnimationFrame(draw) : 0
}

/** Une fusée de temps en temps, parfois deux */
function loop() {
  burst()
  if (Math.random() < 0.35) later(() => burst(), 450)
  later(loop, 4000 + Math.random() * 4000)
}

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  ctx = canvas.value.getContext('2d')
  resize()
  window.addEventListener('resize', resize)
  if (justStruck()) for (let i = 0; i < 24; i++) later(() => burst(1.7), i * 260)
  later(loop, justStruck() ? 8000 : 800)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', resize)
  timers.forEach(clearTimeout)
  cancelAnimationFrame(frame)
})
</script>

<style scoped>
.party { position: fixed; inset: 0; z-index: 40; overflow: hidden; pointer-events: none; }
.party canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.party i { position: absolute; top: -14px; border-radius: 1px; opacity: 0.6; animation: flutter linear infinite; }

@keyframes flutter { to { transform: translate(var(--drift), 103vh) rotate3d(1, 0.6, 0.3, 1440deg); } }

@media (prefers-reduced-motion: reduce) {
  .party { display: none; }
}
</style>
