<template>
  <BaseBotao class="criar" :aria-label="rotulo" :title="rotulo">
    <IconeMais class="criar__icone" />
    <span class="criar__texto criar__texto--completo">{{ rotulo }}</span>
    <span class="criar__texto criar__texto--curto">{{ rotuloCurto }}</span>
  </BaseBotao>
</template>

<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import BaseBotao from '@/componentes/BaseBotao.vue'
import IconeMais from '@/componentes/icones/IconeMais.vue'

// CTA principal de criação das telas ("Novo arquivo", "Nova solicitação",
// "Novo usuário"). Único por tela, sempre no slot `acoes` do CabecalhoPagina.
// - ≥ 600px: BaseBotao primário com "+" e o rótulo completo, no cabeçalho.
// - < 600px: botão flutuante com "+" e o rótulo curto ("Novo"/"Nova"), no canto
//   inferior direito, acima da BarraInferior.
// O nome acessível é sempre o rótulo completo (contém o texto visível).
// Enquanto montado, marca o <body> para a página reservar espaço no fim da
// rolagem e o botão não cobrir o último item da lista.
defineProps({
  rotulo: { type: String, required: true },
  rotuloCurto: { type: String, required: true },
})

const CLASSE_BODY = 'com-botao-flutuante'

onMounted(() => document.body.classList.add(CLASSE_BODY))
onBeforeUnmount(() => document.body.classList.remove(CLASSE_BODY))
</script>

<style scoped>
.criar__icone {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
}
.criar__texto--curto {
  display: none;
}

@media (max-width: 599px) {
  .criar {
    position: fixed;
    /* Acima da BarraInferior: 56px do item + 4px de padding + área segura. */
    bottom: calc(60px + env(safe-area-inset-bottom, 0px) + var(--espaco-md));
    right: var(--espaco-md);
    /* Acima do conteúdo, abaixo da barra (50) e das modais (100). */
    z-index: 40;
    min-height: 56px;
    padding: 0 var(--espaco-lg) 0 var(--espaco-md);
    border-radius: 999px;
    box-shadow: var(--sombra-flutuante);
    font-size: var(--fonte-tamanho-lg);
  }
  .criar__icone {
    width: 24px;
    height: 24px;
  }
  .criar__texto--completo {
    display: none;
  }
  .criar__texto--curto {
    display: inline;
  }
}
</style>

<style>
/* Espaço extra no fim da página para o botão flutuante (56px + respiro) não cobrir
   o último item. Só no celular, onde o botão flutua. */
@media (max-width: 599px) {
  body.com-botao-flutuante .app--com-barra {
    padding-bottom: calc(84px + 56px + var(--espaco-md));
  }
}
</style>
