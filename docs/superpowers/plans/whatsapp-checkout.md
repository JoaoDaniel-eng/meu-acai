# Plano: confirmação do pedido pelo WhatsApp

## Problema e objetivo
O checkout atualmente cria o pedido no servidor, limpa a sacola e mostra um aviso, mas não abre o WhatsApp. A versão de checkout carregada pela página é `public/js/site/model-order-ui.js`; o handler antigo em `public/js/app.js` não está carregado.

## Abordagem
- Após validar o formulário e antes do `await` de criação do pedido, abrir uma aba em branco no gesto do clique final para evitar bloqueio de popup.
- Se o POST for bem-sucedido, montar uma mensagem com os dados retornados pelo servidor e navegar essa aba para `https://wa.me/<número>?text=...`.
- Se o navegador bloquear a aba, mostrar um link seguro e visível para o usuário abrir o WhatsApp manualmente; se o número configurado estiver ausente/inválido, explicar que o pedido foi registrado, sem fingir que a mensagem foi enviada.
- Ao falhar o POST, fechar a aba em branco e manter o erro do pedido.

## Segurança e integridade
- O destino usa host fixo `wa.me`; número deve ser normalizado para dígitos e validado (10–15 dígitos); conteúdo da mensagem é passado por `URLSearchParams`.
- Criar a âncora de fallback com DOM APIs (`textContent`, `href`, `rel`), sem inserir HTML derivado de dados do pedido.
- Nenhuma alteração no backend/banco, não repetir automaticamente o POST e não declarar que o WhatsApp enviou a mensagem: o cliente ainda precisa tocar em “Enviar”.

## Verificação
- Executar testes existentes, lint, formatador e `node --check`.
- Fazer checagem estática do caminho ativo, validação do número e fallback; teste integrado com navegador/WhatsApp real não faz parte deste ambiente.
