# Aviso recorrente de nova versão

## Causa confirmada
A home é servida por uma rota Express que substitui `__BUILD_ID__` e `__SITE_URL__`, mas `/conta.html` era entregue como arquivo estático. A página de conta carrega `diagnostics.js`, que compara `meta[name=build]` com `/api/version`; por isso, seu placeholder literal difere do build real e dispara o aviso repetidamente.

## Correção
Servir `/conta.html` por rota dinâmica, substituindo os mesmos placeholders e carimbando as URLs de CSS/JS com `BUILD_ID`, com `Cache-Control: no-cache`, antes do middleware de arquivos estáticos.

## Segurança e compatibilidade
A mudança só afeta HTML público. Não altera autenticação, banco, tokens ou dados do cliente. Continuam valendo CSP e headers existentes.

## Verificação
Teste HTTP confirma resposta 200, ausência de placeholders, build igual a `BUILD_ID`, URLs versionadas e cache revalidado. Rodar lint e suíte completa.
