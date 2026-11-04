---
inclusion: always
---

# Design system do Secretaria Musical (prioridade sobre sugestões externas)

O projeto já tem um design system próprio. Para qualquer trabalho de UI (telas, componentes, estilos, revisão visual ou de acessibilidade):

1. Leia `design-system/portalmusical/MASTER.md` antes de propor ou escrever UI. Se existir `design-system/portalmusical/pages/<pagina>.md`, ele sobrescreve o MASTER apenas no que divergir.
2. `src/componentes/tokens.css` é a fonte dos valores. Use sempre `var(--token)` e os componentes de `src/componentes/` antes de criar novos.
3. A skill `ui-ux-pro-max` é consultiva: use-a para boas práticas de UX, acessibilidade, padrões de layout e revisão, **sempre dentro** das restrições do MASTER. Não aplicar paletas, fontes, estilos, escalas ou design systems gerados por ela no lugar dos existentes, e não rodar `--design-system --persist` sobre `design-system/portalmusical/` sem pedido explícito.
4. Quando uma recomendação da skill conflitar com o MASTER, siga o MASTER e mencione a divergência como sugestão, sem aplicá-la.
5. Ao adicionar um token ou componente novo (com aprovação), atualize `tokens.css` e o `MASTER.md` na mesma mudança, seguindo a nomenclatura em português.
