<template>
  <div class="desk">
    <header class="desk-top">
      <router-link to="/" class="back">← sebaslive</router-link>
      <div v-if="feed" class="pills">
        <span class="live-pill" :class="{ live: pill.live }">
          <span class="status-dot" aria-hidden="true"></span>{{ pill.text }}
        </span>
        <span class="status-pill" :class="feed.status.state">
          <span class="status-dot" aria-hidden="true"></span>{{ feed.status.text }}
        </span>
        <!-- Not a router-link: another container serves /docs/, and only on ops.sebaslive.xyz -->
        <a v-if="owner" href="/docs/" class="docs-button">
          <span class="material-symbols-outlined" aria-hidden="true">menu_book</span>System docs
        </a>
        <span v-if="owner" class="owner-pill">
          <span class="material-symbols-outlined" aria-hidden="true">lock</span>Sebastiaan · via Cloudflare Access
        </span>
      </div>
    </header>

    <section class="title">
      <h1>Agent desk<span v-if="owner" class="your-view"> · your view</span></h1>
    </section>

    <!-- Before the feed arrives, or when it can't be reached -->
    <section v-if="!feed" class="panel terminal-panel">
      <h2 class="legend">STATUS</h2>
      <p><span class="glyph">$</span> curl {{ FEED_URL }}</p>
      <p v-if="state === 'error'" class="muted">
        <span class="glyph">&gt;</span> The agent desk is offline right now. Try again in a minute.
      </p>
      <p v-else class="muted"><span class="glyph">&gt;</span> loading<span class="cursor" aria-hidden="true"></span></p>
    </section>

    <template v-else>
      <section v-if="feed.waiting?.length" class="waiting">
        <h2>Waiting on you · {{ feed.waiting.length }}</h2>
        <div v-for="w in feed.waiting" :key="w.title" class="waiting-row">
          <div>
            <div class="waiting-title">{{ w.title }}</div>
            <div class="waiting-meta">{{ w.meta }} · {{ ago(w.at) }}</div>
          </div>
          <a :href="w.url" class="waiting-action" target="_blank" rel="noopener noreferrer">{{ w.action }}</a>
        </div>
      </section>

      <div class="stats">
        <div v-for="s in stats" :key="s.label" class="stat">
          <span class="stat-value" :class="{ 'is-waiting': s.waiting }">{{ s.value }}</span>
          <span class="stat-label">{{ s.label }}</span>
        </div>
      </div>

      <section class="block">
        <h2 class="kicker">THE FLOW</h2>
        <AgentFlow :map="feed.map" :waiting="feed.stats.waiting" />
      </section>

      <section class="block">
        <h2 class="kicker">RIGHT NOW</h2>
        <AgentMap :map="feed.map" :waiting="feed.stats.waiting" :recent="feed.recent ?? []" />
      </section>

      <section class="panel terminal-panel recent">
        <h2 class="legend">WHAT JUST HAPPENED</h2>
        <p class="cmd"><span class="glyph">$</span> tail -f agents.log</p>
        <TransitionGroup v-if="recent.length" name="fade" tag="ul" class="log">
          <li v-for="e in recent" :key="e.key">
            <span class="glyph">&gt;</span>
            <time :datetime="e.at" class="faint">{{ clock(e.at) }}</time>
            <span class="who" :class="e.who">{{ e.name }}</span>
            <span class="what">{{ e.text }}</span>
          </li>
        </TransitionGroup>
        <p v-else class="muted"><span class="glyph">&gt;</span> nothing yet</p>
      </section>

      <div class="split">
        <section class="panel terminal-panel activity">
          <h2 class="legend">ACTIVITY</h2>
          <p class="cmd"><span class="glyph">$</span> tail -f activity.log <span class="faint">· last 24 hours</span></p>
          <ul class="log">
            <li v-for="(e, i) in feed.activity" :key="i">
              <span class="glyph">&gt;</span>
              <time :datetime="e.at" class="faint">{{ clock(e.at) }}</time>
              <span class="who" :class="e.role">{{ e.who }}</span>
              <span class="what">{{ e.text }}</span>
            </li>
          </ul>
          <span class="cursor" aria-hidden="true"></span>
        </section>

        <section class="panel usage">
          <h2 class="legend">USAGE &amp; LIMITS</h2>
          <p class="muted small">plan limits · whole subscription, Claude app included</p>
          <div v-for="b in limits" :key="b.key" class="limit-row">
            <div class="split-label">
              <span>{{ b.label }}</span>
              <span v-if="b.missing" class="muted">no recent session</span>
              <span v-else :class="b.level">{{ b.pct }}%</span>
            </div>
            <div class="split-track">
              <div v-if="!b.missing" class="limit-fill" :class="b.level" :style="{ width: b.pct + '%' }"></div>
            </div>
            <span v-if="!b.missing && b.resetsAt" class="faint small">resets {{ dayClock(b.resetsAt) }}</span>
          </div>
          <p v-if="feed.usage.limits?.asOf" class="faint small">as of {{ dayClock(feed.usage.limits.asOf) }}</p>
          <p class="muted small usage-days">tokens per day · last {{ feed.usage.days.length }} days</p>
          <div class="bars" role="img" :aria-label="`Tokens per day, highest ${fmt(maxTokens)}`">
            <span
              v-for="(d, i) in feed.usage.days"
              :key="d.date"
              class="bar"
              :class="{ today: i === feed.usage.days.length - 1 }"
              :style="{ height: Math.max(2, (d.tokens / maxTokens) * 100) + '%' }"
              :title="`${d.date}: ${fmt(d.tokens)} tokens`"
            ></span>
          </div>
          <div class="bar-axis faint"><span>{{ shortDate(feed.usage.days[0]?.date) }}</span><span>today</span></div>
          <div class="usage-totals">
            <div><b>{{ feed.usage.sessions }}</b><span class="muted small">sessions</span></div>
            <div><b>{{ fmt(feed.usage.tokens) }}</b><span class="muted small">tokens</span></div>
          </div>
          <p class="muted small">{{ feed.usage.splitLabel }}</p>
          <div v-for="p in feed.usage.split" :key="p.name" class="split-row">
            <div class="split-label"><span>{{ p.name }}</span><span class="muted">{{ p.pct }}%</span></div>
            <div class="split-track"><div class="split-fill" :style="{ width: p.pct + '%' }"></div></div>
          </div>
        </section>
      </div>

      <section class="panel terminal-panel">
        <h2 class="legend">ONE TASK, START TO FINISH</h2>
        <div class="thread-head">
          <span class="cmd"><span class="glyph">$</span> cat task.log</span>
          <a v-if="feed.thread.url" :href="feed.thread.url" target="_blank" rel="noopener noreferrer" class="small">
            {{ feed.thread.title }} →
          </a>
          <span v-else class="faint small">{{ feed.thread.title }}</span>
        </div>
        <ol class="thread">
          <li v-for="(m, i) in feed.thread.messages" :key="i">
            <span class="who" :class="m.role">{{ m.who }}</span>
            <p class="bubble">
              <span class="glyph">&gt;</span> {{ m.text }} <time :datetime="m.at" class="faint">· {{ clock(m.at) }}</time>
            </p>
          </li>
        </ol>
      </section>

      <section class="block">
        <h2 class="kicker">SERVER</h2>
        <div class="health">
          <div v-for="h in feed.health" :key="h.name" class="health-card">
            <div class="health-name">
              <span class="dot" :class="{ bad: !h.ok }" aria-hidden="true"></span>
              <b>{{ h.name }}</b>
              <span class="sr-only">{{ h.ok ? 'ok' : 'problem' }}</span>
            </div>
            <span class="muted small">{{ h.text }}</span>
          </div>
        </div>
      </section>

      <p class="footnote">
        <template v-if="owner">Full feed, served only on ops.sebaslive.xyz behind Cloudflare Access.</template>
        <template v-else>Private repos, task content and server details are hidden on this public page.</template>
        Updated {{ ago(feed.generatedAt) }}.
      </p>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import AgentFlow from '../components/AgentFlow.vue'
import AgentMap from '../components/AgentMap.vue'
import { limitBars } from '../agent-desk/limits'
import { recentEvents } from '../agent-desk/live'
import { FEED_URL, ago, clock, dayClock, livePill, percent, useAgentDesk } from '../agent-desk/useAgentDesk'

const { feed, state, connection } = useAgentDesk()

const owner = computed(() => feed.value?.viewer === 'owner')
const pill = computed(() => livePill(connection.value))
const recent = computed(() => recentEvents(feed.value.recent))
const limits = computed(() => limitBars(feed.value.usage.limits))

const stats = computed(() => {
  const s = feed.value.stats
  return [
    { value: s.tasksDone7d, label: 'tasks done · 7 days' },
    { value: s.prsMerged7d, label: 'PRs merged · 7 days' },
    { value: s.waiting, label: 'waiting on Sebastiaan', waiting: s.waiting > 0 },
    { value: s.roles, label: 'agent roles' },
    { value: percent(s.uptime30d), label: 'uptime · 30 days' }
  ]
})

const maxTokens = computed(() => Math.max(1, ...feed.value.usage.days.map((d) => d.tokens)))

function fmt(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} M`
  if (n >= 1_000) return `${Math.round(n / 1_000)} k`
  return String(n)
}

function shortDate(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
</script>

<style scoped>
.desk {
  max-width: 1172px;
  margin: 0 auto;
  padding: 0 1.5rem 3rem;
}

.desk-top {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: center;
  justify-content: space-between;
  padding: 1.5rem 0;
  border-bottom: 1px solid var(--border);
}

.back {
  color: var(--text-strong);
  font-weight: 700;
  text-decoration: none;
}

.back:hover {
  color: var(--accent);
}

.pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}

.live-pill,
.status-pill,
.owner-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  font-size: 0.72rem;
}

.status-pill {
  color: var(--text-muted);
  border: 1px solid var(--border);
}

.status-pill.working {
  color: #a7f3d0;
  background: #0f2a22;
  border-color: #14532d;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--text-subtle);
}

.working .status-dot,
.live .status-dot {
  background: var(--accent);
  animation: pulse 2s ease-in-out infinite;
}

/* grey while the stream is down, green and pulsing while it delivers */
.live-pill {
  color: var(--text-muted);
  border: 1px solid var(--border);
  letter-spacing: 1px;
}

.live-pill.live {
  color: var(--accent-3);
  border-color: var(--line);
  font-weight: 700;
}

.owner-pill {
  color: #fde68a;
  background: #2a2210;
  border: 1px solid var(--waiting-line);
}

.owner-pill .material-symbols-outlined,
.docs-button .material-symbols-outlined {
  font-size: 0.9rem;
}

.docs-button {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.8rem;
  border: 1px solid var(--accent);
  border-radius: 6px;
  color: var(--accent-3);
  font-size: 0.72rem;
  font-weight: 700;
  text-decoration: none;
}

.docs-button:hover,
.docs-button:focus-visible {
  background: var(--accent);
  color: var(--terminal-bg);
}

/* large enough to tap */
@media (pointer: coarse) {
  .docs-button {
    min-height: 44px;
  }
}

.title {
  padding: 3rem 0 2rem;
}

h1 {
  font-size: 2.5rem;
  color: var(--text-heading);
  letter-spacing: -0.02em;
}

.your-view {
  font-size: 1rem;
  font-weight: 400;
  color: var(--waiting);
  letter-spacing: 0;
}

.glyph {
  color: var(--accent);
  font-weight: 700;
}

.muted {
  color: var(--text-muted);
}

.faint {
  color: var(--text-subtle);
}

.small {
  font-size: 0.7rem;
}

.cursor {
  display: inline-block;
  width: 0.55em;
  height: 1em;
  margin-left: 0.15em;
  background: var(--accent);
  vertical-align: text-bottom;
  animation: blink 1s step-start infinite;
}

/* panels with their name on the border, like SecretShare's fields */
.panel {
  position: relative;
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 1.5rem 1.25rem 1.1rem;
  background: var(--surface);
}

.terminal-panel {
  background: var(--terminal-bg);
  font-size: 0.75rem;
  line-height: 1.6;
}

.legend {
  position: absolute;
  top: -9px;
  left: 16px;
  padding: 0 8px;
  background: var(--bg);
  border-left: 1px solid var(--line);
  border-right: 1px solid var(--line);
  font-size: 0.62rem;
  font-weight: 400;
  line-height: 16px;
  letter-spacing: 3px;
  color: var(--accent-3);
}

.kicker {
  margin-bottom: 1rem;
  font-size: 0.8rem;
  font-weight: 400;
  letter-spacing: 4px;
  color: var(--accent-3);
}

.block {
  margin-top: 2.5rem;
}

/* waiting on you (owner view only) */
.waiting {
  margin-bottom: 1.5rem;
  padding: 1rem 1.25rem;
  background: var(--waiting-bg);
  border: 1px solid var(--waiting-line);
  border-radius: 12px;
}

.waiting h2 {
  font-size: 0.85rem;
  color: #fde68a;
}

.waiting-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 0;
  border-bottom: 1px dashed #3d3112;
}

.waiting-row:last-child {
  border-bottom: 0;
}

.waiting-title {
  font-size: 0.82rem;
  font-weight: 700;
}

.waiting-meta {
  margin-top: 0.25rem;
  font-size: 0.68rem;
  color: #b6a77a;
}

.waiting-action {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 0 0.9rem;
  border: 1px solid var(--waiting);
  border-radius: 6px;
  color: var(--waiting);
  font-size: 0.75rem;
  font-weight: 700;
  text-decoration: none;
}

.waiting-action:hover {
  background: #2a2210;
}

/* stat tiles */
.stats {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.75rem;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 1rem 1.1rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
}

.stat-value {
  font-size: 1.75rem;
  font-weight: 700;
  color: var(--text-strong);
}

.stat-value.is-waiting {
  color: var(--waiting);
}

.stat-label {
  font-size: 0.68rem;
  color: var(--text-muted);
}

/* what just happened */
.recent {
  margin-top: 2.75rem;
}

.fade-enter-active {
  transition: opacity 0.6s ease, transform 0.6s ease;
}

.fade-enter-from {
  opacity: 0;
  transform: translateY(-4px);
}

/* activity + usage */
.split {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-top: 2.75rem;
}

.activity {
  flex: 999 1 560px;
  min-width: 0;
}

.usage {
  flex: 1 1 300px;
}

.cmd {
  color: var(--text-strong);
}

.log {
  list-style: none;
  margin: 0.5rem 0 0.6rem;
}

.log li {
  display: flex;
  gap: 0.9rem;
  padding: 0.45rem 0;
  border-bottom: 1px dashed #18212d;
}

.log time {
  flex: 0 0 3rem;
}

.log .who {
  flex: 0 0 6.5rem;
}

.log .what {
  min-width: 0;
  color: #c9d4de;
}

.who.me {
  color: var(--waiting);
}

.who.pa {
  color: var(--accent);
}

.who.assistant {
  color: var(--accent-2);
}

.who.reviewer,
.who.builder {
  color: var(--accent-3);
}

.who.worker {
  color: var(--accent);
}

.who.doorbell {
  color: var(--text-muted);
}

.who.server {
  color: var(--text-muted);
}

.bars {
  display: flex;
  align-items: flex-end;
  gap: 5px;
  height: 120px;
  margin-top: 1.1rem;
  border-bottom: 1px solid var(--border);
}

.bar {
  flex: 1;
  background: #1f6f55;
  border-radius: 3px 3px 0 0;
}

.bar.today {
  background: var(--accent);
}

.bar-axis {
  display: flex;
  justify-content: space-between;
  margin-top: 0.35rem;
  font-size: 0.62rem;
}

.usage-totals {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.6rem;
  margin: 1.25rem 0;
}

.usage-totals div {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.usage-totals b {
  font-size: 1.25rem;
}

.split-row {
  margin-top: 0.6rem;
}

.split-label {
  display: flex;
  justify-content: space-between;
  font-size: 0.68rem;
}

.split-track {
  height: 6px;
  margin-top: 0.25rem;
  background: var(--terminal-bg);
  border-radius: 3px;
}

.split-fill {
  height: 6px;
  background: var(--accent);
  border-radius: 3px;
}

/* plan limits: green, amber from 80 % */
.limit-row {
  margin-top: 0.6rem;
}

.limit-fill {
  height: 6px;
  border-radius: 3px;
  background: var(--accent);
}

.limit-fill.high {
  background: var(--waiting);
}

.split-label .ok {
  color: var(--accent);
}

.split-label .high {
  color: var(--waiting);
}

.usage-days {
  margin-top: 1.25rem;
}

/* one task */
.terminal-panel + .terminal-panel,
.split + .terminal-panel {
  margin-top: 2.75rem;
}

.thread-head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: baseline;
  justify-content: space-between;
}

.thread-head a {
  color: var(--accent);
}

.thread {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin-top: 1rem;
}

.thread li {
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
}

.thread .who {
  flex: 0 0 6.5rem;
  padding-top: 0.6rem;
  font-size: 0.7rem;
}

.bubble {
  flex: 1;
  min-width: 0;
  padding: 0.6rem 0.9rem;
  background: #0d131c;
  border: 1px solid #1a2431;
  border-radius: 8px;
  color: #c9d4de;
}

/* server */
.health {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.75rem;
}

.health-card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.9rem 1rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
}

.health-name {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8rem;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 6px var(--accent);
}

.dot.bad {
  background: #f87171;
  box-shadow: 0 0 6px #f87171;
}

.footnote {
  margin-top: 2.5rem;
  font-size: 0.68rem;
  color: var(--text-subtle);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

@keyframes blink {
  50% {
    opacity: 0;
  }
}

@keyframes pulse {
  50% {
    opacity: 0.35;
  }
}

@media (max-width: 860px) {
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .health {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .log li {
    flex-wrap: wrap;
    gap: 0.25rem 0.75rem;
  }

  .log .what {
    flex-basis: 100%;
    padding-left: 1.4rem;
  }

  .thread li {
    flex-direction: column;
    gap: 0.25rem;
  }

  .thread .who {
    flex: none;
    padding-top: 0;
  }

  .bubble {
    width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cursor,
  .working .status-dot,
  .live .status-dot {
    animation: none;
  }

  .fade-enter-active {
    transition: none;
  }
}
</style>
