# Correção do fluxo de login de cliente

## Objetivo
Ao enviar o formulário de login, apresentar um estado de processamento, mostrar erros de validação/autenticação/rede no próprio formulário e, somente após receber e validar uma sessão, encaminhar o cliente ao cardápio (`/#cardapio`).

## Diagnóstico inicial
- `POST /customers/login` já retorna erros JSON e status 400/401/429, além de token e perfil no sucesso.
- `public/js/site/account.js` já captura exceções e escreve `err.message`, mas não indica carregamento nem confere explicitamente a presença de token.
- Após autenticação, o handler atualmente permanece em `#minha-conta`; esse destino não atende ao pedido de abrir o cardápio.
- O formulário é carregado tanto em `index.html` quanto em `conta.html`, então o fluxo precisa funcionar em ambas as páginas.

## Implementação
1. Desabilitar o botão durante o POST, alterar o texto temporariamente e impedir envios duplicados.
2. Validar que a resposta possui token antes de armazená-lo.
3. Revalidar a sessão via `/customers/me`; caso a sessão não seja confirmada, limpar token e mostrar erro sem redirecionar.
4. Em falhas HTTP/rede, preservar o formulário e exibir mensagem acessível junto ao login.
5. Após confirmação, redirecionar para `/#cardapio`.
6. Atualizar a versão de cache do script nas páginas que o carregam.

## Segurança
- Não expor se um telefone está cadastrado; manter a resposta genérica atual “Celular ou senha incorretos.”
- Não registrar senha nem token em logs.
- Manter validação e rate limit existentes no servidor; a validação client-side não substitui a validação do backend.
- Token permanece no armazenamento atual do cliente por compatibilidade com o restante do site.

## Verificação
- Rodar lint e toda a suíte Node.
- Testar com browser automatizado sucesso (token válido leva a `/#cardapio`), credenciais rejeitadas (mensagem mostrada, sem navegação) e falha de rede; usar respostas mockadas, sem alegar autenticação com banco real.
