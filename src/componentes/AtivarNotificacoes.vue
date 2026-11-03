<template>
  <BaseCard v-if="visivel">
    <div class="ativar">
      <p class="ativar__texto">
        Receba avisos de solicitações neste dispositivo, mesmo com o portal fechado.
      </p>
      <BaseBotao variante="secundario" :carregando="ativando" @click="ativar">
        Ativar notificações
      </BaseBotao>
    </div>
  </BaseCard>
</template>

<script setup>
// Convite não intrusivo para ativar as notificações (Spec 25 §2). Só aparece quando o
// browser suporta Push e a permissão ainda não foi decidida. O pedido de permissão
// acontece apenas no clique, nunca automaticamente.
import { computed, ref } from 'vue'
import BaseCard from '@/componentes/BaseCard.vue'
import BaseBotao from '@/componentes/BaseBotao.vue'
import { usarSessao } from '@/composables/usarSessao'
import { usarNotificacoesFcm } from '@/composables/usarNotificacoesFcm'
import { FASE } from '@/servicos/casos_de_uso/notificacoesFcm'

const { estado: sessao } = usarSessao()
const fcm = usarNotificacoesFcm()
const ativando = ref(false)

const visivel = computed(() => fcm.estado.fase === FASE.PENDENTE && !!sessao.usuarioAuth)

async function ativar() {
  ativando.value = true
  try {
    await fcm.ativarPorGesto(sessao.usuarioAuth.uid)
  } finally {
    ativando.value = false
  }
}
</script>

<style scoped>
.ativar {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-md);
}
.ativar__texto {
  margin: 0;
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-texto-suave);
}
@media (min-width: 600px) {
  .ativar {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}
</style>
