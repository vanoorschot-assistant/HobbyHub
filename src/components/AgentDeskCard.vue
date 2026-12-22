<template>
  <!-- Hidden until a real feed has loaded: no empty box, no made-up numbers. -->
  <section v-if="state === 'ok' && feed" class="agent-card-wrap" aria-label="Agent desk">
    <router-link to="/agents" class="agent-card">
      <div class="agent-card-head">
        <div class="agent-card-title">
          <span class="material-symbols-outlined title-icon" aria-hidden="true">terminal</span>
          <h2>Agent desk</h2>
          <span class="tagline">— my home server, working</span>
        </div>
        <span class="status-pill" :class="feed.status.state">
          <span class="status-dot" aria-hidden="true"></span>{{ feed.status.text }}
        </span>
      </div>

      <!-- The flow as on the desk; on a phone the one-line-per-role list instead.
           No usage numbers here: they are not for public view. -->
      <AgentFlow class="card-flow" :map="feed.map" :waiting="feed.stats.waiting" compact />
      <AgentRoleList class="card-roles" :map="feed.map" :waiting="feed.stats.waiting" />

      <div class="agent-card-foot">
        <span class="latest">
          <span class="glyph" aria-hidden="true">&gt;</span>
          {{ feed.latest.text }} · {{ ago(feed.latest.at) }}
          <span class="cursor" aria-hidden="true"></span>
        </span>
        <span class="open">Open dashboard →</span>
      </div>
    </router-link>
  </section>
</template>

<script setup>
import AgentFlow from './AgentFlow.vue'
import AgentRoleList from './AgentRoleList.vue'
import { ago, useAgentDesk } from '../agent-desk/useAgentDesk'

const { feed, state } = useAgentDesk()
</script>

<style scoped>
.agent-card-wrap {
  width: 100%;
  max-width: 800px;
}

.agent-card {
  display: block;
  padding: 1.5rem 1.75rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 12px;
  color: inherit;
  text-decoration: none;
  transition: border-color 0.15s, box-shadow 0.2s;
}

.agent-card:hover,
.agent-card:focus-visible {
  border-color: var(--accent);
  box-shadow: 0 0 18px rgba(16, 185, 129, 0.15);
}

.agent-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.agent-card-title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.title-icon {
  font-variation-settings: 'FILL' 0, 'wght' 300, 'GRAD' 0, 'opsz' 24;
  color: var(--accent);
  font-size: 1.5rem;
}

h2 {
  font-size: 1.1rem;
  color: var(--text-strong);
}

.tagline {
  font-size: 0.75rem;
  color: var(--text-subtle);
}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  font-size: 0.72rem;
  color: var(--text-muted);
  background: var(--terminal-bg);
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

.working .status-dot {
  background: var(--accent);
  animation: pulse 2s ease-in-out infinite;
}

/* Under .agent-card, so these win over the components' own root styles
   (`.flow-row` is display: flex) whatever order the stylesheets load in. */
.agent-card .card-flow {
  margin-top: 1.25rem;
}

.agent-card .card-roles {
  display: none;
  margin-top: 1.25rem;
}

.agent-card-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: 1.1rem;
  padding-top: 1rem;
  border-top: 1px dashed var(--border);
  font-size: 0.75rem;
}

.latest {
  color: var(--text-muted);
}

.glyph {
  color: var(--accent);
  font-weight: 700;
}

.open {
  color: var(--accent);
  font-weight: 700;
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

/* phone: the same breakpoint as the desk */
@media (max-width: 760px) {
  .agent-card .card-flow {
    display: none;
  }

  .agent-card .card-roles {
    display: block;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cursor,
  .working .status-dot {
    animation: none;
  }
}
</style>
