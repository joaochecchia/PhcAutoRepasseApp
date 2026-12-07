# PHC Auto — app mobile

Orienta o trabalho neste repositório. Comunique-se com o usuário em português brasileiro.

## O que é

App mobile (iOS e Android) do PHC Auto Repasse, marketplace de repasse de veículos: carros, motos, caminhões, caminhonetes, barcos e linha amarela. O site já existe em https://phcauto.com e o código dele está em `../PhcAutoRepasse` (`frontend/` em React + Vite, `backend/` em Spring Boot).

- O app usa **o mesmo backend** do site. Não há backend próprio do app.
- O app deve ter **todas as funcionalidades do site**, incluindo o painel administrativo com observabilidade. O mapa de telas está na skill `phc-app-paridade`.
- A interface é **diferente da do site**: é um app nativo, com navegação por abas, gestos e animações fluidas. Não é o site encolhido numa WebView.
- O repositório `../PhcAutoRepasse` é referência de leitura. Só altere algo lá quando o usuário pedir.

## Stack

- Expo (SDK mais recente estável na criação do projeto) com React Native e TypeScript estrito.
- Deve rodar no **Expo Go**. Só entram bibliotecas que funcionam no Expo Go; se uma funcionalidade exigir build de desenvolvimento, avise o usuário antes de adicioná-la. Exceção aprovada em 17/11/2026: as notificações push (`expo-notifications`) só funcionam num build de desenvolvimento; no Expo Go o resto do app continua funcionando e a tela de Notificações explica a limitação.
- Expo Router (rotas em `src/app`), Reanimated + Gesture Handler para animação e gestos, `expo-haptics`, `expo-image`, `expo-secure-store`.
- TanStack Query para dados do servidor. Estado global só para sessão, tema e favoritos de visitante.
- `@stomp/stompjs` para o chat, como no site.
- Instale pacotes com `npx expo install <pacote>`, nunca com `npm install` direto.

## Estrutura

Siga a skill `expo-project-structure`:

```
assets/images/          logo e foto de capa (as mesmas do site)
src/app/                rotas do Expo Router, e só rotas
src/screens/            corpo das telas
src/components/         componentes reutilizados
src/api/                cliente HTTP, chamadas por domínio e contratos
src/hooks/  src/utils/
src/theme.ts            tokens de cor, espaçamento, tipografia e movimento
```

Arquivos em kebab-case. `src/api/contracts.ts` nasce de `../PhcAutoRepasse/frontend/src/lib/contracts.ts`.

## Regras do produto

- **Regra de negócio só no backend.** O app exibe, coleta e valida formato. Preço, elegibilidade, cotas, FIPE e permissões vêm da API.
- Nunca chame do app um serviço externo que exija segredo. ViaCEP, que é público, pode ser chamado direto, como no site.
- Sessão e tokens ficam só no `expo-secure-store`. Nunca em AsyncStorage, log, URL ou mensagem de erro.
- Todo fluxo assíncrono tem carregando, vazio, erro com "tentar de novo", desabilitado e sucesso. Não esconda erro no console.
- Texto curto em pt-BR, do domínio de veículos, sem frases genéricas.
- Tema claro e escuro desde a primeira tela, seguindo o sistema, com troca manual.
- Acessibilidade: rótulo em todo controle, alvo de toque de 44 pt ou mais, fonte dinâmica, e respeito a "reduzir movimento".
- Não adicione dependência nem abstração sem necessidade real.

## Interface

Detalhes na skill `phc-app-design`. O essencial pedido pelo usuário:

- **Barra inferior** com Início, Buscar, **Anunciar** (no centro, em destaque), Favoritos e Menu.
- **Busca em destaque no topo** da tela inicial, com atalho para mensagens ao lado.
- **Banner com foto** logo abaixo. Hoje usa `assets/images/hero.jpg`; no futuro o espaço será vendido a anunciantes, então já nasce como carrossel alimentado por uma lista.
- Vitrine com abas (Vitrine PHC, Zero km, Seminovo, Repasse, Vendidos), carrosséis de recomendados e atalhos por faixa de preço.
- **Animações fluidas**, incluindo a abertura do app com a marca PHC Auto (`logo-light.png` no tema claro e `logo-dark.png` no escuro, as mesmas da splash nativa). A marca nova (18/11/2026) está em `assets/images/brand/`; os ícones e as versões recortadas saem dela. Ícone do app (27/11/2026): `phc-auto-icone-claro.webp` (branco) é o ícone do launcher, da Play Store e do iOS no modo claro; `phc-auto-icone-escuro.webp` (preto) só aparece no modo escuro (ícone escuro do iOS, `logo-dark.png` na logo do app e na abertura, e `app-mark-dark.png` no aviso interno). O Android não troca o ícone do launcher pelo tema; no modo escuro ele usa o monocromático (ícone temático).
- As capturas de outros apps de veículos que o usuário enviou são **referência de estrutura**. Nunca copie marca, nome, logo, texto ou arte de terceiros.

## Skills

Carregue a skill antes de escrever código da área dela.

| Quando | Skill |
|---|---|
| Qualquer tarefa neste repositório | `phc-app-mobile` |
| Chamada à API, login, sessão, chat, upload | `phc-app-api` |
| Tela, componente, tema, animação da marca | `phc-app-design` |
| Decidir o que construir ou conferir cobertura | `phc-app-paridade` |
| Qualquer tarefa Expo (ponto de entrada) | `expo-overview` |
| Animação, gesto, transição, háptico | `expo-animation` e `react-native-best-practices` |
| Navegação e abas | `expo-router` |
| Componentes nativos, estilo | `expo-native-ui`, `expo-ui` |
| Tokens e consistência visual | `expo-design-system` |
| Requisições e cache | `expo-data-fetching` |
| Revisão de design de qualquer tela | `apple-design` (instalada em `~/.claude/skills`) |
| Direção estética | `frontend-design` |

A origem e a licença das skills de terceiros estão em `.claude/skills/README.md`.

## Modal no iOS (bug recorrente)

Já travou o app no iOS mais de uma vez: a última foi o "Está tudo certo, continuar" do Anunciar, que não fazia nada quando havia rascunho salvo (corrigido em 03/12/2026). No Android não acontece, então o bug passa despercebido.

- **A causa:** o `Modal` do React Native se apresenta a partir da tela onde está montado. Se ele está na raiz e uma tela com `presentation: 'modal'` (ou qualquer tela aberta por cima dela) está na frente, o iOS recusa sem dar erro. O modal não aparece, o estado fica "aberto" e os toques seguintes não fazem nada.
- **Como já está resolvido:** `DialogHost` e `PermissionSheetHost` ficam na raiz e também em cada tela que abre como folha no iOS, pelo `screenLayout` do `Stack` em `src/app/_layout.tsx`. `showDialog` e `showPermissionSheet` usam o host montado por último. Mantenha `MODAL_ROUTES` igual às rotas com `presentation: 'modal'`.
- **Ao criar um diálogo, uma folha ou um overlay global novo com `Modal`:** siga o mesmo modelo (host por tela em folha e pilha de hosts), ou monte o `Modal` dentro da própria tela, nunca só na raiz.
- **Outros cuidados que já estão no código:** só feche depois do `onShow`, porque fechar durante a abertura deixa uma camada invisível que engole os toques. Se o `onShow` não chegar, desista após um tempo limite. Só abra galeria, câmera ou compartilhar depois do `onDismiss`, senão o iOS descarta a tela nativa.
- **Para testar:** no iPhone, abra o diálogo ou a folha a partir de uma tela em folha (Anunciar, Comprar, Entrar, Criar conta) e também da tela aberta por cima dela (ex.: Anunciar › Corrigir meus dados).

## Como rodar e testar

O backend local sobe pelo Docker Compose do repositório do site:

```bash
cd ../PhcAutoRepasse/backend
docker compose up -d
docker compose logs -f backend   # espere "Started BackendApplication"
```

Ele escuta em `127.0.0.1:8080`. Sem `EXPO_PUBLIC_API_URL`, o app usa o computador que serve o Metro na porta 8080 (`src/api/client.ts`); o endereço em uso aparece em Menu › Sobre › Servidor (só em desenvolvimento; o app publicado não mostra essa linha). Para fixar outro:

| Onde o app roda | `EXPO_PUBLIC_API_URL` |
|---|---|
| Emulador Android | `http://10.0.2.2:8080` |
| Simulador iOS | `http://127.0.0.1:8080` |
| Celular com Expo Go na mesma rede | `http://<IP da máquina>:8080`, com `BACKEND_BIND=0.0.0.0` no `.env` do backend |
| Produção | `https://phcauto.com`: `npm run start:prod` no Metro; já é o padrão dos perfis `preview` e `production` do EAS e de todo build de loja |

Arquivos `.env*` com valores reais não entram no git; mantenha um `.env.example`.

Teste primeiro contra o backend local. Contra produção, só quando o usuário pedir, e nunca crie, edite ou apague dados reais sem autorização explícita dele.

Antes de dizer que algo está pronto:

```bash
npx tsc --noEmit
npx expo lint
npx expo-doctor
```

Depois abra a tela no Expo Go ou emulador, em claro e escuro, e confira os estados de carregando, vazio e erro. Diga o que foi verificado no aparelho e o que não foi.

## Login

Resolvido em 10/11/2026 com o **modo app** do backend (cabeçalho `X-PHC-Cliente: app`, tokens no corpo, sessão deslizante de 90 dias, Google com código de uso único e PKCE). Detalhes e limites na skill `phc-app-api`.

**Sessão não cai ao atualizar o app (07/12/2026).** Depois de uma atualização pela Play a pessoa saiu da conta e o login pediu o código. Duas proteções: (1) no app, falha ao ler o armazenamento seguro não é o mesmo que não ter sessão. `secureStorage.read` tenta 3 vezes e lança `StorageUnavailableError`; nesse caso `restore()` mostra o login sem apagar nada (`markUnreadable`) e `renewSession` trata como falta de rede. Só apague a sessão guardada quando a leitura funcionou e voltou vazia. (2) No backend (`RefreshTokenService`), se o app reenviar o refresh anterior porque não recebeu a resposta da renovação (app encerrado pela atualização, rede caiu), o servidor revoga o sucessor nunca usado e emite outro, em vez de revogar a família.

**O app exige conta (04/12/2026).** Sem sessão, a primeira tela é o login (`/entrar`), que também é a vitrine da marca: foto do `hero.jpg` em movimento lento no topo e o formulário numa folha por cima. Em `src/app/_layout.tsx`, as rotas da conta ficam em `Stack.Protected` com `redirectTo="/entrar"`; só `entrar`, `auth`, `cadastro` e `redefinir-senha` ficam de fora (o cadastro com a Apple termina numa etapa própria já com a sessão aberta, e a troca de senha encerra a sessão e ainda mostra a confirmação). A navegação só monta depois de ler o armazenamento seguro (`restoring` em `session-store.ts`), então a home não pisca para quem cai no login. Sair da conta ou a sessão cair leva ao login sozinho; os `router.push('/entrar')` que restam nas telas só servem para quem chega a elas sem sessão. No backend a restrição de visitante do site continua desligada para o app (`ANUNCIOS_VISITANTE_RESTRINGIR_APP=false`), porque as versões já publicadas não exigem login.

## Pontos em aberto

Decisões que ainda precisam do usuário. Não as presuma resolvidas.

1. **Chat em tempo real.** O WebSocket do backend só aceita as origens configuradas em `APP_CORS_ALLOWED_ORIGINS`. Pode ser preciso ajustar o backend para o app.
2. **Pagamento com cartão.** A tokenização e o 3DS da Cielo usam scripts de navegador; no app provavelmente rodam numa WebView.
3. ~~Assinatura de planos nas lojas~~ — **decidido em 18/11/2026** (ver "Assinaturas e lojas").
4. ~~Consulta completa por placa~~ — **histórico no app em 07/12/2026** (ver "Consulta completa por placa").

## Assinaturas e lojas

Decisão do usuário em 18/11/2026: o app é **só de consumo** dos planos, no Android e no iPhone. A contratação, a troca e o pagamento de plano acontecem só no site (Cielo, webhook e reconsulta no backend); a assinatura é da conta e vale no app ao entrar.

- O app **não** vende plano: sem catálogo de planos, sem preços, sem botão ou link de compra, sem WebView de pagamento de plano, sem Google Play Billing nem compra da Apple. Convites de "assine/veja planos" viram textos neutros que levam a Menu › Meu plano.
- Pode: mostrar o plano em vigor, validade, limites, uso, benefícios incluídos e avisos (vencido, pendente, renovação recusada); desligar a renovação automática e pedir reembolso (gestão da conta).
- **Só no Android** há uma frase sem link: "A contratação e a troca de plano são feitas no site phcauto.com" (a Google Play permite em app de consumo, sem link direto). **No iPhone, nenhuma menção a comprar fora do app** (App Store 3.1.3, fora dos EUA).
- Compra de **veículo** (bem físico) pela Cielo continua no app: as duas lojas exigem meio próprio para bens físicos.
- Risco conhecido na Apple: a regra 3.1.3(b) pede que itens de assinatura multiplataforma também existam como compra da Apple. App só de consumo e sem nenhuma menção a compra costuma passar, mas a decisão é do revisor. Se a Apple exigir, as saídas são compra da Apple (StoreKit) ou, no Brasil, o link externo com a compra da Apple lado a lado (regras de junho de 2026).

## Consulta completa por placa

Decisão do usuário em 26/11/2026. O site vende a consulta completa (Cielo + Direct Data, um laudo só) desde 27/11/2026; o app ganhou o histórico em 07/12/2026, no mesmo modelo dos planos.

**Como está no app (07/12/2026):** Menu › Consultas completas (`/consultas-completas`, `src/screens/full-reports/`) lista as consultas da conta (placa, data, situação, sem preço). O detalhe mostra a situação, o andamento das três bases (atualiza a cada 5 s enquanto consulta) e, concluída, o laudo no layout do app e o botão "Baixar laudo em PDF" (baixa com a sessão por `downloadPrivateFile` em `src/api/client.ts` e abre a folha de compartilhar). Com pagamento em aberto, o app troca a mensagem do backend ("Pague o Pix…") por texto neutro (`statusMessage`), não mostra Pix nem boleto e só deixa desistir. A lista e o detalhe mostram um cartão em destaque, sem link nem botão, "As consultas completas são feitas no site phcauto.com" (`SiteNotice`), e o mesmo cartão fica na Consulta por placa, abaixo do campo e fora do resultado (pedido do usuário em 07/12/2026). **Exceção à regra do iPhone:** em 07/12/2026 o usuário decidiu mostrar esse cartão também no iOS, avisado de que ele contraria a 3.1.1/3.1.3 da App Store e pode levar à recusa do app (inclusive dos planos, que seguem a mesma regra). Se a Apple recusar, a correção é voltar a esconder o `SiteNotice` no iOS. A Consulta por placa ganha o atalho "Minhas consultas completas" apenas quando a conta já tem alguma. Endpoints: `GET /placas/consultas-completas`, `GET /{id}`, `POST /{id}/cancelamento`, `GET /{id}/laudo`, `GET /{id}/pdf`.

O texto abaixo é a decisão original; o que diz "vai" já vale.

O site vai vender duas consultas avulsas pagas, cerca de R$ 20 e R$ 50: a **resumida** (respostas sim ou não) e a **detalhada** (todos os campos). No app elas seguem o **mesmo modelo dos planos**: compra só no site, e o app só mostra o que a conta já comprou. Por isso não há biblioteca de compra e tudo continua no Expo Go.

- **Consulta simples:** fica como está em Consulta por placa, grátis dentro da cota do mês. O backend define a cota.
- **Minhas consultas completas:** lista das consultas que a conta comprou no site (placa, tipo, data, situação). Ao tocar, o resultado completo abre no layout do app.
- **Créditos:** se o site vender crédito em vez de consulta por placa, o app mostra o saldo e deixa gastar um crédito numa placa digitada. Saldo, validade e consumo ficam no backend. Esse fluxo tem um risco um pouco maior na Apple (parece liberar recurso pago); se o revisor recusar, ele sai do iPhone e fica só a lista.
- **Não pode no app:** preço, "comprar", "desbloquear", botão ou link para o site. Também não pode teaser no resultado da consulta simples ("dados bloqueados, veja a consulta completa"). Vale nas duas plataformas.
- **Frase sem link só no Android:** "As consultas completas são feitas no site phcauto.com." No iPhone, nenhuma menção, como no plano.
- **Textos da Consulta por placa:** corrigidos em 26/11/2026; o app não mostra mais "Assinantes consultam sem limite" nem "Ver planos" e troca a mensagem de limite do backend (`ConsultarPlacaUseCase`, que convida a assinar) por texto próprio. Mantenha assim.
- **Backend necessário:** listar as consultas completas da conta, abrir uma pelo id e, no modelo de créditos, saldo e consumo de crédito.
- **Lojas:**
  - Google Play aceita app só de consumo (risco baixo).
  - Na Apple vale o mesmo risco da 3.1.3(b) dos planos, um pouco maior porque o relatório é conteúdo digital lido no app. Nas notas ao revisor, dizer que o app dá acesso ao que a conta adquiriu em phcauto.com e não vende nada digital.
  - Plano B, só se a Apple exigir: as duas consultas também como compra da Apple, ao lado do site. Isso pede build de desenvolvimento e o backend validando o comprovante.
- **A confirmar:** as regras da Apple para o Brasil (junho de 2026) dizem que texto estático sem link não paga taxa. Se isso valer sem aceitar os termos do Brasil, a frase do Android pode passar a aparecer também no iPhone, nas consultas e no plano. Ver https://developer.apple.com/support/payment-options-on-the-app-store-in-brazil
