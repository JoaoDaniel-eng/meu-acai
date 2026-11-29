# Fundo das fotos nos cards do cardápio

- **Modo:** extensão pontual da interface existente; manter a identidade, o layout e os controles dos cards.
- **Preservar:** foto inteira do produto (`object-fit: contain`), proporção atual, textos e comportamento responsivo.
- **Melhorar:** substituir o fundo lilás claro constante da moldura por uma cor de fundo calculada a partir das bordas da foto carregada, para integrar melhor a imagem em temas claro e escuro.
- **Fallback:** manter a cor atual se a imagem não carregar, o canvas não estiver disponível ou o navegador impedir a leitura dos pixels.
- **Escopo técnico:** atuar apenas em `.model-product-photo` do cardápio. Não editar arquivos de foto nem alterar o armazenamento de imagens.
