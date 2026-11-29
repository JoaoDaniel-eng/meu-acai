# Plano técnico — melhorias do pedido

## Critérios de aceite

1. No checkout moderno, preencher nome, telefone, endereço e bairro a partir de `localStorage.acaiCustomerDetails`. A opção “Lembrar meus dados neste aparelho” fica marcada por padrão, pode ser desmarcada e, após pedido aceito, controla a persistência somente local. Não criar conta nem enviar preferências a novo endpoint.
2. Permitir até 20 camadas de qualquer opção paga (preço maior que zero), independentemente de sua categoria. A primeira custa o preço cadastrado; cada camada seguinte custa `max(0, preço-base - 100 centavos)`. Mostrar totais atualizados, enviar `optionLayers` em cada item e manter o servidor como autoridade de preço.
3. Incluir a aba “Favoritos” nas abas do cardápio. Permitir salvar uma combinação nomeada (produto, tamanho, opções, calda, camadas e observação), adicioná-la à sacola e removê-la. Favoritos funcionam sem login, ficam neste navegador e têm limite de 20.
4. O montador de sorvete oferece as mesmas categorias, opções, limites, caldas e camadas do montador de açaí. No açaí tradicional, mostrar uma escolha opcional “metade açaí e metade sorvete”; se ativada, exigir apenas o sabor de sorvete. Tamanho e complementos seguem sendo montados normalmente, e o preço não muda por selecionar meio a meio.

## Decisões de implementação e segurança

Reaproveitar a chave e os campos locais existentes, preservando compatibilidade com checkout legado e preferências. Nome, telefone e endereço não serão enviados a novo serviço nem copiados para favoritos. O cliente pode desativar a lembrança; os controles de preferências existentes seguem disponíveis.

A API já aceita `optionLayers`; `src/services/pricing.js` contém parser, limite e fórmula em centavos, e `src/routes/orders.js` valida o mapa e persiste as camadas no snapshot JSONB do item. Atualizar a elegibilidade de camadas de “extra/mousse” para “qualquer opção paga”, no servidor e nas interfaces, rejeitando camadas para opções gratuitas. Sem migração ou acesso ao banco.

Itens e pedidos históricos sem `layers` continuam equivalendo a uma camada; snapshots antigos não serão recalculados. Corrigir os fluxos públicos de edição/repetição para transmitir e recalcular `optionLayers`, sem reduzir silenciosamente quantidades existentes.

Favoritos locais armazenam seleção/IDs e nome, não preços. No uso, revalidar produto, tamanho e opções contra o cardápio atual e calcular valor atual apenas para apresentação; a API continua recalculando o pedido. Escapar conteúdo renderizado e validar inputs no cliente e servidor existente.

O meio a meio usa o campo já suportado `halfIceCreamId` e o snapshot `halfIceCream` da API; só é enviado para açaí tradicional e o sabor precisa corresponder a um produto de sorvete disponível. Sorvetes passam a aceitar os mesmos adicionais/calhas na UI e continuam sujeitos às mesmas validações server-side de opções e camadas. Nenhum novo endpoint ou dado de cliente é criado.

## Verificação prevista

Atualizar testes unitários de elegibilidade e fórmula; executar `npm test`, `npm run lint` e `npm run format:check`; verificar sintaxe, checkout/favoritos, igualdade dos montadores e seleção meio a meio com Playwright, usando API simulada se a aplicação não puder iniciar sem banco de produção. Revisar os arquivos finais e a integridade do ZIP. Não publicar nem implantar.

## Confirmação pós-pedido via Pix

- Depois de registrar um pedido Pix, mostrar o código copia e cola em destaque, o total e um contador inicial de dez minutos identificado como prazo recomendado.
- O Pix atual é estático: a interface deve informar que o prazo não é expiração real. Ao zerar, manter o código disponível e orientar a pessoa a confirmar com a loja antes de pagar.
- O cliente inicia a conversa somente ao tocar em “Confirmar pedido pelo WhatsApp”; não abrir WhatsApp automaticamente para pedidos Pix. A mensagem reutiliza o resumo do pedido já existente.
- Se o servidor não retornar payload Pix, informar que o pedido foi registrado sem código disponível e orientar contato com a loja. A confirmação pode ser restaurada na mesma aba via `sessionStorage`, com validação dos dados e do destino `https://wa.me/`.
- Não alterar BR Code, banco, pedidos históricos ou deploy; atualizar cache busting e validar os estados inicial, cópia, prazo concluído e fallback.

## Loja fechada e navegação do checkout

Quando `/api/store` indicar `openNow: false`, o passo de entrega informa que a loja está fechada para pedidos imediatos e convida o cliente a agendar. O cliente precisa selecionar um horário disponível antes de continuar; se não houver horários, a interface informa que é necessário falar com a loja. A validação server-side continua sendo a autoridade final. Durante o checkout, “Voltar” fica sempre visível no topo à esquerda; retorna à etapa anterior ou à sacola na primeira etapa, enquanto “Quase lá” fica centralizado no cabeçalho.


## Formatação do WhatsApp e retorno ao cardápio

- A mensagem “Confirmar pedido pelo WhatsApp” separa saudação, itens, valores, previsão e dados do cliente com parágrafos legíveis. Cada item mostra quantidade, produto/tamanho, adicionais (ou “Sem adicionais”) e preço; o resumo inclui subtotal, entrega/retirada, colher, total, previsão, forma de pagamento, agendamento e observações quando aplicável.
- Para pagamentos via Pix, incluir um emoji de alerta e a frase em negrito indicando que o pedido só será preparado após o envio do comprovante.
- A tela Pix mostra “Já fiz o Pix” logo abaixo de “Copiar código Pix”; o botão fecha a confirmação e retorna ao cardápio, sem declarar ou verificar pagamento automaticamente.
- Manter Pix estático, pedidos, banco e regras de preço existentes; invalidar o cache dos assets alterados e validar o texto e a navegação com Playwright.
