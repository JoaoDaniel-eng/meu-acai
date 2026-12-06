# Funcionalidade: Combos montáveis

## Requisitos

- Quando existir ao menos um combo ativo, a loja deve mostrar a categoria **Combos** e seus cards ordenados; sem combos ativos, a categoria fica oculta.
- Ao iniciar um combo, o cliente configura individualmente cada slot de açaí tradicional, dentro do tamanho fixo do slot, e pode escolher apenas complementos/caldes gratuitos disponíveis.
- O cliente pode avançar e voltar entre slots, copiar a montagem de um slot para os demais compatíveis, ver progresso e retomar o rascunho após recarregar.
- Só é possível adicionar o combo quando todos os slots obrigatórios estiverem montados. No carrinho e no pedido, ele permanece como um único item com detalhes expansíveis por slot.
- O preço fechado vem do cadastro no servidor e é recalculado no backend. Valores enviados pelo navegador nunca são autoridade.
- Combos coexistem com itens avulsos, sorvetes e trufados. A promoção percentual antiga só conta açaís avulsos. Se houver combo, qualquer cupom no pedido é recusado.
- Produtos, cupons, carrinho e fluxo de checkout atuais continuam compatíveis.
- Administração pode criar, editar, reordenar, ativar/desativar combos e configurar slots sem alterar código.

## Regras comerciais confirmadas

- Lista inicial e preço fechado: Casal Delivery R$ 40,00; Família Delivery R$ 52,00; Açaí com Mousse R$ 25,00; Noite de Filme R$ 47,00; Pra Experimentar R$ 25,00.
- Os sabores/complementos citados na descrição são sugestões, não obrigatórios nem porções compartilhadas.
- Cada slot é montado de forma independente.
- Complementos gratuitos do cardápio (categorias sem custo, como acompanhamentos e caldas) são permitidos. Opções pagas não são permitidas nos slots dos combos.
- Cupons não são combináveis com combos.
- A promoção percentual existente por quantidade fica habilitada somente para a quantidade de açaís avulsos.
- Os tamanhos listados são fixos: Casal 2 × 500 ml; Família pote 1 litro + 500 ml; Açaí com Mousse 500 ml; Noite de Filme 2 × 700 ml; Pra Experimentar 2 × 300 ml.

## Arquitetura

- **Frontend:** preservar o site vanilla JS/CSS e o módulo `public/js/site/model-order-ui.js`; adicionar uma experiência de seleção/montagem por slots que invoca o mesmo formulário de montagem existente com parâmetros (produto/tamanho fixo, limites e categorias elegíveis). Persistir apenas rascunho serializável do combo no `localStorage`. Representar o combo no estado do carrinho como uma linha (`type: 'combo'`) cujo preço de exibição é ilustrativo e recalculado pelo servidor no pedido.
- **Backend:** Express existente. `/api/menu` entrega combos ativos e slots legíveis publicamente. Novas rotas `/api/admin/combos` usam a autenticação administrativa que já protege `src/routes/admin.js`. `POST /api/orders` carrega cada cadastro ativo do PostgreSQL, valida IDs/slot/tamanho/opções livres, normaliza os detalhes a partir dos registros do menu e atribui o preço fechado do cadastro. Os demais itens avulsos seguem `buildOrderItem` e `priceOrder` existentes.
- **Dados:** tabela `combos` para dados comerciais/ordenação/status e `combo_slots` (ou JSONB validado) para a configuração por slot; persistir IDs e regras de slot de forma extensível para tipos futuros, habilitando agora somente `acai`. Os pedidos usam a coluna JSONB `orders.items` existente; novas linhas trazem `type: 'combo'`, `comboId`, snapshots de identificação e preço e `slots` detalhados.
- **Estoque:** para validação e baixa, expandir os slots dos combos em unidades de produto/tamanho, sem somar seus preços individuais ao preço do combo; preservar validação de estoque e atualização/cancelamento de pedidos.
- **Compatibilidade:** itens sem `type` continuam tratados como avulsos (legado). A promoção recebe contagem de açaís avulsos, não slots de combo. O cupom é validado com a regra explícita de ausência de combo e, adicionalmente, a rota de pedido rejeita combinações cupom+combo no servidor.

## Segurança e tratamento de erros

- Todas as alterações do cadastro são restritas a `requireAdmin` e usam SQL parametrizado.
- Validar no servidor ids, nomes/tamanho máximos, URL de imagem, preço inteiro em centavos, ordem, slots (quantidade limitada, tipo conhecido, obrigatoriedade e regra de tamanho), e valores de opções. Rejeitar tamanho inativo/esgotado, adicionais pagos, IDs duplicados/desconhecidos e slots incompletos.
- O cliente não envia preço, nome, descrição ou permissão como fonte de verdade. O backend reconstrói as escolhas usando os cadastros ativos.
- Renderização HTML usa escape de texto já existente; URLs de imagem aceitam apenas HTTPS ou caminhos locais.
- Preservar limites de tamanho de payload e validação de pedido/rate limiting que já existem.
- Erros comerciais são apresentados como 4xx sem expor SQL nem detalhes internos.

## Plano de implementação

1. [ ] Implementar migração idempotente de tabelas e seeded combos iniciais sem sobrescrever alterações administrativas futuras.
2. [ ] Criar serviço puro de regras/normalização de combos com testes unitários.
3. [ ] Expor combos ativos em `/api/menu` e endpoints autenticados CRUD/reordenação no admin.
4. [ ] Adicionar gestão de combos no painel atual.
5. [ ] Integrar cards/categoria, fluxo responsivo por slots, cópia de montagem e rascunho persistido à montagem existente.
6. [ ] Integrar tipo de item no carrinho, resumo expansível, validação de cupom e montagem do payload.
7. [ ] Validar e precificar combos no backend; contar somente itens avulsos para a promoção e expandir slots para estoque.
8. [ ] Atualizar fluxos de edição, impressão, pedidos administrativos/histórico conforme necessário para preservar detalhes do combo.
9. [ ] Executar testes, lint e validação manual/automatizada; revisar diff e segurança.
10. [ ] Após verificação, criar commit e publicar na Render conforme autorização do usuário; confirmar health check e deploy ativo.
