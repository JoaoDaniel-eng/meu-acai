# Prévia correta de frete grátis no checkout

## Causa identificada
O limite de frete grátis está salvo em `free_delivery_min` e a API pública já informa 5.000 centavos (R$ 50,00). A criação do pedido aplica esse limite no servidor. Porém, a interface do cardápio calculava `deliveryFee()` apenas com a tarifa do bairro, sem consultar o limite; por isso o carrinho continuava exibindo e somando o frete.

## Correção aplicada
A prévia do navegador agora alinha o cálculo visual à regra do servidor: zera a entrega quando o valor pago pelos produtos, após descontos de combo e cupom, alcança o mínimo configurado. O total visual também considera o desconto de combo. O carrinho mostra “Grátis” quando aplicável e “Escolha o bairro” somente enquanto não houver bairro selecionado. Ao carregar as configurações da loja, o drawer aberto é atualizado. O valor final continua validado e calculado no servidor.

## Verificação local
- Playwright: R$ 50,00 sem frete; R$ 49,99 com frete; desconto de combo que reduz o valor pago abaixo do limite; cupom que reduz o valor pago abaixo do limite.
- Suíte automatizada: 192 testes passaram.
- Lint, `node --check` e `git diff --check` passaram.


## Evidência do site ao vivo antes da correção
Em 29/11/2026, `GET https://meu-acai.onrender.com/api/store` respondeu `freeDeliveryMinCents: 5000` (R$ 50,00), `comboDiscountPercent: 0` e `comboMinItems: 2`. Isso confirma que a configuração estava salva; a divergência ocorria na função `deliveryFee()` do navegador, que retornava sempre a tarifa do bairro selecionado.
