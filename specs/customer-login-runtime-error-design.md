# Correção da falha de login na página de conta

## Diagnóstico
A página de conta compartilha o script `public/js/site/account.js` com a página inicial. Após a resposta de login, `loadCustomerAccount()` escreve no formulário de perfil e também presume que há campos `#checkout-form [name=phone]` e `[name=customerName]`. A página `/conta.html` não inclui necessariamente o checkout; portanto, uma resposta de login bem-sucedida pode ser seguida por `TypeError` ao atualizar a interface. O `catch` do login interpreta qualquer `TypeError` como falha de rede e mostra uma orientação incorreta para conferir a internet.

A API de produção foi verificada sem credenciais: `/api/health` responde 200 e a rota de login responde 400 com dados vazios, confirmando que o serviço e o endpoint estão alcançáveis. Isso não verifica a senha nem a disponibilidade do banco para uma conta específica.

## Plano
1. Tornar a sincronização do perfil/checkout tolerante a elementos opcionais em páginas que não renderizam o checkout.
2. Distinguir falhas reais de `fetch` (rede) de erros de interface/resposta, evitando classificar qualquer `TypeError` como problema de internet.
3. Acrescentar uma regressão automatizada para a página sem checkout e executar testes/lint.
4. Verificar o resultado em ambiente local com respostas de API simuladas; depois publicar a alteração no repositório autorizado.

## Segurança e escopo
Manter a autenticação e as respostas da API existentes; não registrar nem repetir senhas, não alterar dados de clientes e não contornar a validação do servidor. O teste usa respostas simuladas e nenhum dado real de cliente.
