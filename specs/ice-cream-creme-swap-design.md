# Troca pontual de disponibilidade no cardápio de sorvetes

## Objetivo
Adicionar **Sorvete de Creme** usando a mesma foto de card do **Sorvete de Ninho Trufado** e deixar o Ninho indisponível no cardápio, mantendo a possibilidade de reativá-lo pelo painel administrativo.

## Abordagem
- Aplicar uma migração de dados idempotente durante a inicialização do banco, protegida por transação e marcador próprio em `settings`.
- Criar o creme como produto `ice_cream`, atribuir a imagem `/images/sorvete-ninho-trufado-copo-card.webp` e copiar os tamanhos, preços e disponibilidade-base do açaí tradicional, conforme o seed atual de sorvetes.
- Desativar o produto de Ninho uma única vez; não repetir a desativação em inicializações futuras, para que uma reativação posterior pelo Admin seja respeitada.
- Não excluir produto, tamanho, cliente ou pedido; nenhuma tabela de pedidos será alterada.
- O Admin existente lista todos os produtos e permite alterar disponibilidade e imagem; o estado `active=false` do Ninho deve aparecer desmarcado nesse painel.

## Segurança e integridade
- SQL parametrizado para nomes e caminhos; nenhuma entrada pública nova nem alteração na autorização administrativa.
- Operação transacional com lock para evitar duplicação em inicializações concorrentes.
- Seed tolera reinícios; tamanhos já existentes e ajustes manuais não são sobrescritos.

## Verificação
- Testes, lint e checagem do diff antes do commit.
- Após o deploy, confirmar que a API pública lista o creme com o caminho de imagem esperado e não lista o Ninho ativo; conferir o identificador do build servido.
