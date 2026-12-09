<template>
  <span
    class="w-loading-animation"
    :class="`w-loading-animation--${preset}`"
    :style="style"
    role="presentation">
    <i
      v-for="n in PARTS[preset]"
      :key="n"
      class="w-loading-animation__part"
      :style="{ '--i': n - 1 }" />
  </span>
</template>

<script>
/**
 * The presets a site may pick, in the order the Theme screen offers them. The schema of the theme
 * (`backend/api/schemas/site.ts`) holds the same list as an enum, and each key has a label under
 * `admin.theme.loadingPreset.<key>`.
 */
export const LOADING_PRESETS = [
  'ring',
  'atom',
  'orbit',
  'radar',
  'half-circle',
  'hollow-dots',
  'scaling-squares',
  'swapping-squares',
  'fulfilling-square',
  'semipolar',
  'flower',
  'trinity-rings'
]
</script>

<script setup>
import { computed } from 'vue'

/**
 * The loading animation a site picks under Admin -> Theme (`theme.loadingAnimation`,
 * `loadingColor`, `loadingSpeed`). Drawn by the header's page load indicator and by the full-screen
 * `WLoadingOverlay`, and nowhere else: every other spinner stays the fixed `WSpinner`.
 *
 * Every preset draws with `currentColor` alone and has no surface of its own, so it needs no dark
 * mode rule: an empty `color` leaves the surrounding class to decide, which is how "automatic" keeps
 * the accent in the header and white in the overlay. `ring` is the same ring `WSpinner` draws.
 */
const props = defineProps({
  /** One of `LOADING_PRESETS`. */
  preset: {
    type: String,
    default: 'ring'
  },
  /** Width and height, as a CSS length. */
  size: {
    type: String,
    default: '24px'
  },
  /** A CSS color. Empty to inherit the surrounding text color. */
  color: {
    type: String,
    default: ''
  },
  /** A percentage of the preset's own pace, 50 to 200. */
  speed: {
    type: Number,
    default: 100
  }
})

/** How many plain child elements each preset draws with. */
const PARTS = {
  ring: 0,
  atom: 4,
  orbit: 2,
  radar: 1,
  'half-circle': 2,
  'hollow-dots': 3,
  'scaling-squares': 4,
  'swapping-squares': 4,
  'fulfilling-square': 1,
  semipolar: 4,
  flower: 8,
  'trinity-rings': 3
}

const style = computed(() => ({
  width: props.size,
  height: props.size,
  color: props.color || undefined,
  '--sp-speed': props.speed
}))
</script>

<style scoped>
/*
  One cycle of every preset lasts `--sp-dur`: the preset's own `--sp-base`, scaled by the stored
  speed. Staggered parts offset their delay by a fraction of the same value, so the speed moves the
  whole figure together.
*/
.w-loading-animation {
  /*
    `display` is set here and not with a utility, for the reason `WSpinner` gives: Quasar's
    unlayered `!important` display utilities would defeat the `v-show` the header puts on this.
  */
  display: inline-block;
  position: relative;
  flex-shrink: 0;
  vertical-align: middle;
  --sp-base: 1s;
  --sp-dur: calc(var(--sp-base) * 100 / var(--sp-speed));
}

/*
  Reduced motion slows every preset to one cycle in 2s at the fastest, regardless of what the stored
  speed says, and never stops it: a frozen spinner reads as a hung page.
*/
@media (prefers-reduced-motion: reduce) {
  .w-loading-animation {
    --sp-dur: max(calc(var(--sp-base) * 100 / var(--sp-speed)), 2s);
  }
}
/* -> Twinned under the Reduce Motion profile setting; see `css/_animation.scss` */
.body--reduce-motion .w-loading-animation {
  --sp-dur: max(calc(var(--sp-base) * 100 / var(--sp-speed)), 2s);
}

.w-loading-animation__part {
  position: absolute;
  display: block;
  box-sizing: border-box;
}

/* -> Ring: the ring `WSpinner` draws, at the same thickness and pace */

.w-loading-animation--ring {
  --sp-base: 0.7s;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: w-la-spin var(--sp-dur) linear infinite;
}

/* -> Atom: three tilted ellipses around a pulsing core */

.w-loading-animation--atom {
  --sp-base: 1.2s;
  animation: w-la-spin var(--sp-dur) linear infinite;
}
.w-loading-animation--atom .w-loading-animation__part {
  inset: 30% 0;
  border: 2px solid currentColor;
  border-radius: 50%;
  transform: rotate(calc(var(--i) * 60deg));
}
.w-loading-animation--atom .w-loading-animation__part:nth-child(4) {
  inset: 40%;
  border: 0;
  background: currentColor;
  animation: w-la-pulse var(--sp-dur) ease-in-out infinite;
}

/* -> Orbit: a dot circling a faint ring */

.w-loading-animation--orbit .w-loading-animation__part {
  inset: 0;
  border-radius: 50%;
}
.w-loading-animation--orbit .w-loading-animation__part:nth-child(1) {
  border: 2px solid currentColor;
  opacity: 0.3;
}
.w-loading-animation--orbit .w-loading-animation__part:nth-child(2) {
  animation: w-la-spin var(--sp-dur) linear infinite;
}
.w-loading-animation--orbit .w-loading-animation__part:nth-child(2)::before {
  content: '';
  position: absolute;
  top: 0;
  left: 37.5%;
  width: 25%;
  height: 25%;
  border-radius: 50%;
  background: currentColor;
}

/* -> Radar: a wedge sweeping round a circle */

.w-loading-animation--radar {
  --sp-base: 1.4s;
  border: 2px solid currentColor;
  border-radius: 50%;
}
.w-loading-animation--radar .w-loading-animation__part {
  inset: 2px;
  border-radius: 50%;
  background: conic-gradient(transparent 0 65%, currentColor);
  opacity: 0.8;
  animation: w-la-spin var(--sp-dur) linear infinite;
}

/* -> Half circle: two half rings turning against each other */

.w-loading-animation--half-circle .w-loading-animation__part {
  inset: calc(var(--i) * 25%);
  border: 2px solid transparent;
  border-radius: 50%;
}
.w-loading-animation--half-circle .w-loading-animation__part:nth-child(1) {
  border-top-color: currentColor;
  border-left-color: currentColor;
  animation: w-la-spin var(--sp-dur) linear infinite;
}
.w-loading-animation--half-circle .w-loading-animation__part:nth-child(2) {
  border-bottom-color: currentColor;
  border-right-color: currentColor;
  animation: w-la-spin var(--sp-dur) linear infinite reverse;
}

/* -> Hollow dots: three rings in a row that grow and shrink in turn */

.w-loading-animation--hollow-dots .w-loading-animation__part {
  top: 37.5%;
  left: calc(var(--i) * 37.5%);
  width: 25%;
  height: 25%;
  border: 2px solid currentColor;
  border-radius: 50%;
  transform: scale(0);
  animation: w-la-grow var(--sp-dur) ease-in-out infinite;
  animation-delay: calc(var(--sp-dur) * (var(--i) - 3) / 3);
}

/* -> Scaling squares: four squares that scale in a wave */

.w-loading-animation--scaling-squares {
  --sp-base: 1.2s;
}
.w-loading-animation--scaling-squares .w-loading-animation__part {
  width: 40%;
  height: 40%;
  background: currentColor;
  animation: w-la-shrink var(--sp-dur) ease-in-out infinite;
}
.w-loading-animation--scaling-squares .w-loading-animation__part:nth-child(1) {
  top: 5%;
  left: 5%;
}
.w-loading-animation--scaling-squares .w-loading-animation__part:nth-child(2) {
  top: 5%;
  right: 5%;
  animation-delay: calc(var(--sp-dur) / -4);
}
.w-loading-animation--scaling-squares .w-loading-animation__part:nth-child(3) {
  right: 5%;
  bottom: 5%;
  animation-delay: calc(var(--sp-dur) / -2);
}
.w-loading-animation--scaling-squares .w-loading-animation__part:nth-child(4) {
  bottom: 5%;
  left: 5%;
  animation-delay: calc(var(--sp-dur) * -3 / 4);
}

/* -> Swapping squares: four squares that each move on to the next corner together */

.w-loading-animation--swapping-squares {
  --sp-base: 2s;
}
.w-loading-animation--swapping-squares .w-loading-animation__part {
  top: 0;
  left: 0;
  width: 35%;
  height: 35%;
  border: 2px solid currentColor;
  animation: w-la-swap var(--sp-dur) ease-in-out infinite;
  animation-delay: calc(var(--sp-dur) * var(--i) / -4);
}

/* -> Fulfilling square: a frame that turns, then fills and empties */

.w-loading-animation--fulfilling-square {
  --sp-base: 2.4s;
}
.w-loading-animation--fulfilling-square .w-loading-animation__part {
  inset: 10%;
  border: 2px solid currentColor;
  overflow: hidden;
  animation: w-la-frame var(--sp-dur) ease-in-out infinite;
}
.w-loading-animation--fulfilling-square .w-loading-animation__part::before {
  content: '';
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  background: currentColor;
  animation: w-la-fill var(--sp-dur) ease-in-out infinite;
}

/* -> Semipolar: concentric half rings, each lagging the one outside it */

.w-loading-animation--semipolar {
  --sp-base: 1.5s;
}
.w-loading-animation--semipolar .w-loading-animation__part {
  inset: calc(var(--i) * 12.5%);
  border: 2px solid transparent;
  border-top-color: currentColor;
  border-left-color: currentColor;
  border-radius: 50%;
  animation: w-la-spin var(--sp-dur) ease-in-out infinite;
  animation-delay: calc(var(--sp-dur) * var(--i) / -10);
}

/* -> Flower: eight petals that swell round a center in turn */

.w-loading-animation--flower {
  --sp-base: 1.2s;
}
.w-loading-animation--flower .w-loading-animation__part {
  inset: 0;
  transform: rotate(calc(var(--i) * 45deg));
}
.w-loading-animation--flower .w-loading-animation__part::before {
  content: '';
  position: absolute;
  top: 5%;
  left: 40%;
  width: 20%;
  height: 20%;
  border-radius: 50%;
  background: currentColor;
  animation: w-la-shrink var(--sp-dur) ease-in-out infinite;
  animation-delay: calc(var(--sp-dur) * var(--i) / -8);
}

/* -> Trinity rings: three rings turning on three different axes */

.w-loading-animation--trinity-rings {
  --sp-base: 1.5s;
}
.w-loading-animation--trinity-rings .w-loading-animation__part {
  inset: calc(var(--i) * 15%);
  border: 2px solid currentColor;
  border-radius: 50%;
}
.w-loading-animation--trinity-rings .w-loading-animation__part:nth-child(1) {
  animation: w-la-turn-x var(--sp-dur) linear infinite;
}
.w-loading-animation--trinity-rings .w-loading-animation__part:nth-child(2) {
  animation: w-la-turn-y var(--sp-dur) linear infinite;
}
.w-loading-animation--trinity-rings .w-loading-animation__part:nth-child(3) {
  animation: w-la-spin var(--sp-dur) linear infinite;
}

@keyframes w-la-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes w-la-turn-x {
  to {
    transform: rotateX(360deg);
  }
}

@keyframes w-la-turn-y {
  to {
    transform: rotateY(360deg);
  }
}

@keyframes w-la-pulse {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(0.5);
  }
}

@keyframes w-la-grow {
  0%,
  100% {
    transform: scale(0);
  }
  50% {
    transform: scale(1);
  }
}

@keyframes w-la-shrink {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(0.4);
  }
}

/* The square moves on by its own width plus the gap, 65% of the box over a 35% square */
@keyframes w-la-swap {
  0%,
  15% {
    transform: translate(0, 0);
  }
  25%,
  40% {
    transform: translate(185.7%, 0);
  }
  50%,
  65% {
    transform: translate(185.7%, 185.7%);
  }
  75%,
  90% {
    transform: translate(0, 185.7%);
  }
  100% {
    transform: translate(0, 0);
  }
}

@keyframes w-la-frame {
  0% {
    transform: rotate(0);
  }
  25%,
  50% {
    transform: rotate(180deg);
  }
  75%,
  100% {
    transform: rotate(360deg);
  }
}

@keyframes w-la-fill {
  0%,
  25% {
    height: 0;
  }
  50%,
  75% {
    height: 100%;
  }
  100% {
    height: 0;
  }
}
</style>
