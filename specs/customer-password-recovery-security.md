# Recuperação segura de senha de cliente

## Requisitos

Sem um provedor de verificação de telefone configurado, o sistema não deve redefinir a senha apenas porque alguém conhece o número cadastrado. A pessoa sem acesso à conta deve iniciar contato com a loja; a redefinição deve ser feita por um administrador autenticado após verificação manual de identidade. A alteração administrativa continua gerando uma senha temporária e exigindo troca no próximo login.

## Interface

Remover da área pública os campos de nova senha e confirmação. A ação “Esqueci minha senha” explica o procedimento seguro e oferece contato com o WhatsApp da loja, com o telefone informado opcionalmente incluído na mensagem apenas depois de a pessoa clicar. A interface nunca coleta ou transmite a nova senha por essa via e apresenta erros claros se o número da loja não estiver configurado.

## Backend

Desativar `POST /api/customers/reset-password` como operação de mutação; responder `410 Gone` com orientação genérica sem consultar nem alterar a tabela de clientes. Preservar o fluxo autenticado de redefinição pelo administrador, com senha temporária aleatória, `must_change_password=true` e exigência de troca após o login. Nenhuma migração ou mudança no banco é necessária.

## Segurança e verificação

- Não revelar se o telefone informado corresponde a uma conta; não permitir reset público nem por enumeração.
- A operação que altera a senha permanece atrás de `requireAdmin`; a consulta pública do número da loja só serve para compor um link iniciado voluntariamente pelo cliente.
- Testar API com telefone/senha válidos e comprovar resposta 410 sem operação de banco; testar no navegador que o formulário não pede nova senha e que o WhatsApp abre somente após clique.
- Preservar cadastro, login, troca de senha autenticada, redefinição administrativa, Pix e pedidos; não alterar schema/banco nem publicar/deploy.
