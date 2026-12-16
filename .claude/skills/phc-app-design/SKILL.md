---
name: phc-app-design
description: Identidade visual, estrutura das telas e movimento do app mobile PHC Auto - barra inferior com Anunciar em destaque, busca no topo, banner com foto, vitrine, cards de veículo, tema claro/escuro, animação de abertura com a logo. Use ao criar ou alterar qualquer tela, componente visual, tema, ícone, splash ou animação do app.
---

# Design — app PHC Auto

O app tem interface própria, diferente do site, mas a mesma marca. Use junto:

- `apple-design` para revisar cada tela contra as diretrizes da Apple (carregue também a referência de multiplataforma dela, por ser React Native).
- `expo-animation` para toda decisão de movimento. As curvas, molas e durações vêm de lá, não de estimativa.
- `expo-design-system` para tokens e `expo-native-ui` / `expo-ui` para controles nativos.
- `frontend-design` para direção estética.

## Marca

- Logo (27/11/2026, enviada pelo usuário): o ícone quadrado de cantos arredondados com "PHC", a grade de câmbio e "AUTO" em vermelho. Artes originais em `assets/images/brand/` (`phc-auto-icone-claro.webp`: fundo branco; `phc-auto-icone-escuro.webp`: fundo preto). No app use o componente `BrandLogo` (`src/components/brand-logo.tsx`), que escolhe `logo-light.png` (tema claro) ou `logo-dark.png` (tema escuro) pelo tema; recebe só o lado (`size`). Essas duas imagens saem de `icon.png` e `icon-dark.png` com os cantos recortados (raio de 22,5% do lado, `BRAND_CORNER`) e um contorno fino, e são também a splash nativa (`app.json`, com variante `dark`). Ícones (`icon*.png`, `android-icon-*`, `notification-icon.png`, `app-mark*.png`, `favicon.png`) são gerados das artes. Não redesenhe nem recolore. A marca horizontal de 18/11 (`phc-auto-logo-fundo-*.webp`) e os arquivos `phc-auto-logo.jpeg` e `phc-auto-logo-dark.png` não são mais usados no app.
- Paleta, a mesma do site (visual "showroom editorial" de 15/12/2026, `../PhcAutoRepasse/frontend/src/styles/base.css`). Tokens em `src/theme.ts`:

| Token | Claro | Escuro |
|---|---|---|
| fundo (`bg`) | `#fbfaf7` (bege claro) | `#121315` |
| superfície | `#fff` | `#1c1d20` |
| sutil | `#f4f2ee` | `#17181b` |
| texto | `#1d1d1f` | `#f1f1f2` |
| apagado | `#6f6d68` | `#a4a5ac` |
| borda (divisórias) | `#e4e1d9` | `#323339` |
| vermelho | `#cd1923` | `#ed424b` |
| vermelho pressionado | `#af111b` | `#ce2b35` |
| bloco escuro (`ink`, `inkRaised`, `inkLine`, `inkText`, `inkMuted`) | `#111113` … | `#0a0a0b` … |
| bom negócio (abaixo da FIPE) | `#28704a` | `#8bd4aa` |

- Estilo editorial: cartões e campos brancos com **anel** (`ring(colors)`: contorno de 1px quase transparente e sombra curta) no lugar da borda cinza; cantos `radius` (campos 14, cartões 16, blocos 20–24); botões, chips e abas em pílula (abas segmentadas: trilho `subtle`, ativa em `surface` com anel); títulos Manrope 800 com `tracking` negativo; sobretítulo (`overline`) 11px em maiúsculas espaçadas, em `muted`; um bloco escuro (`ink`) por tela no máximo, com o vermelho como acento (ex.: números da Início, cartão da conta no Menu).
- Vermelho é a cor de ação e de marca: use com parcimônia, uma ação principal por tela. Verde só para preço abaixo da FIPE e selos de confiança.
- Tipografia: títulos em Manrope e texto em DM Sans, como no site, via `expo-font`, com suporte a fonte dinâmica.
- Ícones: uma única família no app inteiro.

## Referências do usuário

O usuário enviou capturas de outro app de veículos como inspiração de **estrutura**: barra inferior, busca no topo, banner, carrossel de recomendados, atalhos por preço. Aproveite a organização. Não copie nome, logo, cores exatas, textos, campanhas ou arte de terceiros, e não crie telas que possam ser confundidas com as deles.

## Barra inferior

Cinco itens: **Início · Buscar · Anunciar · Favoritos · Menu**.

- Anunciar fica no centro e em destaque: botão vermelho elevado, maior que os vizinhos, com ícone de "+" e rótulo.
- Como o destaque central é customizado, use `Tabs` do Expo Router com barra própria, e não `NativeTabs`. Mantenha o comportamento de plataforma: área segura, rótulo sempre visível, alvo de 44 pt, estado selecionado em vermelho, háptico leve no toque.
- Anunciar sem sessão leva ao login e depois volta ao fluxo de anúncio, como no site.
- Menu reúne conta, meus anúncios, mensagens, planos, fila de espera, compras, lojistas, Pátio PHC, tabela FIPE, privacidade, tema e, para admin e dono, o painel administrativo.
- Troca de aba não desliza nem anima o conteúdo.

## Tela inicial, de cima para baixo

1. **Topo**: logo pequena, campo de busca largo e arredondado com texto de exemplo ("Busque por marca ou modelo") e, ao lado, o atalho de mensagens com contador de não lidas.
2. **Banner com foto**: carrossel de cantos arredondados com indicador de páginas. Começa com `assets/images/hero.jpg`. É alimentado por uma lista (imagem, destino, rótulo acessível), porque o espaço será de anunciantes no futuro. Com um item só, não mostra indicador nem gira sozinho.
3. **Números da plataforma**: "veículos à venda agora" e "vendidos pelo PHC" (`GET /anuncios/numeros`).
4. **Tipos de veículo** e **localização** ("Todo o Brasil", cidade, UF ou perto de mim) como atalhos de busca.
5. **Vitrine** com abas: Vitrine PHC, Zero km, Seminovo, Repasse, Vendidos. Aba ativa com sublinhado vermelho que acompanha o toque.
6. **Recomendados**: carrossel horizontal de cards, com contador e "Ver todos".
7. **Pesquise por preço**: atalhos em pílulas vermelhas que abrem a busca já filtrada.

## Login (primeira tela sem sessão)

Desde 04/12/2026 o app exige conta, então o login é o "outdoor" da marca (`src/screens/login/billboard.tsx`): a foto `hero.jpg` ocupa cerca de 46% da altura com aproximação lenta de ida e volta, um rastro de luz vermelha atravessa a foto na altura da lanterna na entrada, e a frase da marca ("Seu próximo caminho começa aqui"), os números de `GET /anuncios/numeros` e os tipos de veículo sobem em sequência. Sobre a foto o texto é sempre branco, nos dois temas, com escurecimento por gradiente. O formulário fica numa folha de cantos arredondados que sobe por cima da foto. Com o teclado aberto ou no código de verificação, a foto encolhe para a faixa da marca. Com "reduzir movimento", a foto fica parada e tudo só esmaece. É a única foto de veículo do repositório: para variar o fundo, a fonte precisa ser própria ou licenciada.

## Card de veículo

Foto com proporção fixa, marca e modelo, versão, preço em destaque, ano e cidade/UF, coração de favorito. Selos quando houver: abaixo da FIPE, vendido, lote, loja verificada. Compacto e fácil de comparar; sem card dentro de card.

## Movimento

Siga a sequência da skill `expo-animation`: primeiro decidir se anima, depois o propósito, depois a ferramenta mais simples. Resumo aplicado a este app:

- **Abertura**: a splash nativa mostra a logo parada no tema do sistema (branca sobre branco no claro, preta sobre `#121315` no escuro). Ao carregar, a splash em Reanimated (`splash-overlay.tsx`) assume com a logo na mesma posição e tamanho (168 pt): a marca afunda de leve e volta com mola, dois contornos vermelhos no formato do ícone se expandem e somem, um reflexo atravessa o ícone, aparece "Repasse de veículos" e tudo dissolve para a tela inicial enquanto o conteúdo sobe. Dura cerca de 1,4 s, nunca segura o app depois que os dados chegaram, e com "reduzir movimento" vira um simples esmaecer. No Expo Go a splash nativa configurada não aparece igual; valide a passagem num build.
- **Carregamento**: esqueletos com o formato do conteúdo, não rodinha no meio da tela. Puxar para atualizar usa o controle nativo.
- **Toque**: resposta de pressão quase imperceptível em cards e botões; háptico leve em favoritar, trocar de aba e concluir ação.
- **Favoritar**: o coração é o lugar do pequeno momento de prazer.
- **Navegação**: transições nativas da pilha; filtros, localização e confirmações em folhas nativas (`formSheet`).
- **Galeria do anúncio**: deslizar entre fotos e pinçar para ampliar, com gesto contínuo e interrompível.
- Nada de animação em ações repetidas dezenas de vezes por sessão. Anime só transform e opacidade, na thread de UI.
- Worklets (`useAnimatedReaction`, `useAnimatedStyle`, gestos) só capturam shared values, números, textos e objetos simples. Nunca capture algo importado de um arquivo que exporta componentes (ex.: uma constante de outro arquivo de tela): o worklet leva o módulo inteiro para a thread de UI e o app cai no iOS e no Android sem mostrar erro (16/12/2026: os cards da foto do login, depois removidos). Copie o valor para uma constante numérica local antes.
- A apresentação do primeiro acesso (`src/screens/onboarding`) abre uma vez por aparelho para todo mundo, antes da home ou do login (`AppShell` em `src/app/_layout.tsx`); a marca de vista é `SEEN_KEY` em `src/hooks/use-onboarding.ts`.

## Qualidade

Antes de fechar uma tela: confira em claro e escuro, em tela pequena e grande, com fonte ampliada e com "reduzir movimento"; sem texto cortado nem rolagem horizontal acidental; e passe a revisão da `apple-design`.
