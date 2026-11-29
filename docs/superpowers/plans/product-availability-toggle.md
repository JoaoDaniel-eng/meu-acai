# Plano: status Ativo/Desativado para produtos no painel

## Objetivo
Deixar explícito no painel administrativo que um produto (incluindo sabores trufados) pode ser desativado temporariamente e reativado sem exclusão ou alteração de preços/estoque.

## Abordagem
- Reutilizar `products.active`, já existente no schema, no endpoint PATCH autenticado `/admin/menu/products/:id` e no filtro do catálogo público.
- Trocar o checkbox ambíguo “Disponível” por um seletor explícito “Ativo” / “Desativado” para o produto inteiro.
- Explicar no painel que desativar oculta o produto do cardápio e preserva seu cadastro; tamanhos continuam com controles independentes.
- Enviar somente o booleano validado que o servidor já aceita; preservar demais campos e controles de tamanho.

## Segurança e integridade
- A alteração continua protegida pelo middleware `requireAdmin` aplicado antes das rotas de administração.
- Não introduzir SQL nem aceitar status arbitrário: converter apenas as opções estritas para booleano.
- Não excluir nem alterar dados, preços ou estoque ao alternar o status.

## Verificação
- Executar a suíte existente, lint e formatação/verificações aplicáveis.
- Inspecionar o diff para confirmar que nenhuma operação destrutiva ou de deploy foi incluída.
