import { onBeforeUnmount, onMounted, ref } from 'vue'

// The current time as a ref that moves on every `ms`, so what depends on the
// clock (a plan limit past its reset time) changes also in a quiet hour
// without a new feed.
export const NOW_TICK_MS = 60_000

// Sets `now` to the current time every `ms`; returns the function that stops it.
export function startTicking(now, ms = NOW_TICK_MS) {
  const timer = setInterval(() => {
    now.value = Date.now()
  }, ms)
  return () => clearInterval(timer)
}

// For a component: ticks while it is on the page.
export function useNow(ms = NOW_TICK_MS) {
  const now = ref(Date.now())
  let stop = null
  onMounted(() => {
    now.value = Date.now()
    stop = startTicking(now, ms)
  })
  onBeforeUnmount(() => stop?.())
  return now
}
