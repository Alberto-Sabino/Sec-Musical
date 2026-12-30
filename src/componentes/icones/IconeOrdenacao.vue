<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <g :opacity="direcao === 'asc' ? 1 : 0.35">
      <path d="m3 8 4-4 4 4" />
      <path d="M7 4v16" />
    </g>
    <g :opacity="direcao === 'desc' ? 1 : 0.35">
      <path d="m21 16-4 4-4-4" />
      <path d="M17 20V4" />
    </g>
  </svg>
</template>

<script setup>
defineProps({
  direcao: { type: String, default: null },
})
</script>
