# Açaí da Roça

Site de pedidos e painéis de operação do Açaí da Roça. O cliente monta o pedido no cardápio e, depois do registro no servidor, pode abrir o WhatsApp com a mensagem preenchida. O pagamento é combinado com a loja; o site não processa pagamentos.

## Requisitos

- Node.js 20 ou mais recente
- PostgreSQL

## Rodar localmente

1. Copie `.env.example` para `.env` e preencha os valores.
2. Instale as dependências e inicie o servidor:

```sh
npm install
npm run dev
```

Para iniciar sem reinício automático, use `npm start`. O site fica em `http://localhost:3000`; os painéis ficam em `/admin` e `/dev`.

Na primeira inicialização, o servidor cria o schema e os dados iniciais. A conta de administração é criada quando `ADMIN_EMAIL` e `ADMIN_PASSWORD` estão definidos. A conta do painel de desenvolvimento é opcional e usa `DEV_EMAIL` e `DEV_PASSWORD`.

## Configuração

O arquivo `.env.example` lista as variáveis usadas pelo projeto. As principais são:

- `DATABASE_URL`: conexão com o PostgreSQL.
- `JWT_SECRET`: segredo aleatório com pelo menos 32 caracteres.
- `ADMIN_EMAIL` e `ADMIN_PASSWORD`: acesso ao painel da loja.
- `WHATSAPP_NUMBER`: número da loja com DDI e DDD.
- `DEV_EMAIL` e `DEV_PASSWORD`: acesso opcional ao painel `/dev`; a senha precisa ter pelo menos 10 caracteres.

Em produção, configure os valores no serviço de hospedagem. Não publique o arquivo `.env` nem backups, pois eles podem conter dados de clientes. As integrações opcionais de notificações e armazenamento de imagens podem ser configuradas no próprio serviço de hospedagem.

## Publicar no Render

Crie um Web Service conectado ao repositório, com `npm install` no build e `npm start` na inicialização. Configure as variáveis do `.env.example` nas configurações do serviço. O banco pode ser local ou hospedado, como no Neon. Em produção, use HTTPS para habilitar a instalação do PWA.

## O que o sistema faz

- Cardápio de açaís, sorvetes e produtos trufados, com tamanhos e adicionais.
- Sacola, retirada ou entrega, cálculo de preço no servidor e frete configurável.
- Pedidos imediatos ou agendados, acompanhamento, histórico e confirmação pelo WhatsApp.
- Cupons, combos, fidelidade, avaliações moderadas e notificações push opcionais.
- Painel da loja para pedidos, cardápio, estoque, caixa, relatórios, clientes e configurações.
- Painel `/dev` separado para contas, auditoria, erros e backup.
- PWA instalável. O catálogo e as APIs precisam de internet para registrar pedidos.

Antes de receber pedidos, confira no painel os preços, bairros, taxas, horários, dados do WhatsApp e informações da política de privacidade. Alguns valores iniciais são exemplos e precisam ser confirmados pela loja.

## Testes e qualidade

```sh
npm test
npm run lint
npm run format:check
```

`npm test` executa os testes automatizados; a suíte atual não exige um banco PostgreSQL ativo. `npm run format` aplica o Prettier aos arquivos JavaScript do servidor, dos testes e da interface.

## Código e documentação

- `src/server.js` inicia o servidor; `src/app.js` monta a aplicação Express.
- `src/routes/` contém as rotas HTTP e `src/services/` reúne regras de negócio testáveis.
- `src/db/` cuida da conexão e da inicialização do banco.
- `public/` contém o site, os painéis e os recursos estáticos. Os scripts são carregados em ordem pelas páginas; os arquivos `main.js` coordenam a inicialização de cada área.
- `specs/` guarda decisões de comportamento e segurança. As instruções de estoque, impressora, cupons e fotos ficam nos arquivos Markdown da raiz.

O projeto usa HTML, CSS e JavaScript no navegador, sem framework de frontend, e Node.js, Express e PostgreSQL no servidor.
