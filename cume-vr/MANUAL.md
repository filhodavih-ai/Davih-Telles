# Cume VR – Manual

Cume VR é um jogo de escalada em realidade virtual para o **Meta Quest 3**.
Você escala paredões de **montanhas reais**: o relevo é baixado na hora de bancos de dados
de elevação por satélite, então a forma da montanha, os vales e o mar em volta são os de verdade.

O jogo roda no **navegador do Quest** (WebXR), então não precisa de APK, modo desenvolvedor nem cabo.

---

## 1. Montanhas

| Montanha | Lugar |
|---|---|
| Pão de Açúcar | Rio de Janeiro, Brasil |
| Pedra da Gávea | Rio de Janeiro, Brasil |
| Half Dome | Yosemite, EUA |
| El Capitan | Yosemite, EUA |
| Tre Cime di Lavaredo | Dolomitas, Itália |
| Matterhorn | Alpes, Suíça / Itália |
| Monte Fitz Roy | Patagônia, Argentina |
| Monte Everest | Himalaia, Nepal / China |

O jogo procura o trecho mais íngreme perto do cume e monta a via de escalada ali.
Depois do paredão, você ainda caminha pela crista até a bandeira do cume.

---

## 2. Colocar no Quest 3

O Quest precisa abrir o jogo por um endereço **https://**. Escolha **uma** das opções abaixo.

### Opção A – GitHub Pages (recomendada, o site fica sempre no ar)

O jogo está no repositório `filhodavih-ai/Davih-Telles`, na pasta `cume-vr`,
no branch `claude/blissful-cori-1r5j58`.

1. No computador ou no celular, abra o repositório no GitHub.
2. Faça o merge do branch `claude/blissful-cori-1r5j58` no branch principal.
   Se preferir não fazer o merge: vá em **Settings → Pages** e, em *Build and deployment*, escolha
   **Deploy from a branch**, branch `claude/blissful-cori-1r5j58`, pasta **/ (root)**, e clique em **Save**.
   (O jogo de pintura que já estava no site continua lá, porque ele também está nesse branch.)
3. Espere de 1 a 3 minutos para o GitHub publicar.
4. O endereço do jogo fica:

   **https://filhodavih-ai.github.io/Davih-Telles/cume-vr/**

### Opção B – Netlify Drop (sem mexer no GitHub)

1. No computador, baixe o repositório: no GitHub, **Code → Download ZIP**, e descompacte.
2. Abra **https://app.netlify.com/drop** e arraste a pasta **`cume-vr`** para a página.
3. O Netlify mostra um endereço `https://….netlify.app`. Esse é o endereço do jogo.
   Sem conta, o Netlify apaga o site depois de um tempo: crie uma conta grátis e clique em *Claim* para mantê-lo.

### No headset

1. Coloque o Quest 3 e conecte no **Wi-Fi** (o jogo baixa o relevo da internet).
2. Abra o app **Navegador** (Meta Quest Browser).
3. Digite o endereço do jogo (Opção A ou B). Dica: salve nos **favoritos** para não digitar de novo.
4. Escolha a montanha e a dificuldade. Espere aparecer *“… pronto!”* embaixo dos botões.
5. Aperte **Entrar no VR** e aceite a permissão que o navegador pedir.
6. Jogue em pé, numa área livre de pelo menos **2 m × 2 m** (configure o Guardião em *escala de sala*).
   Você vai esticar os braços para todos os lados.

> Use os **controles** (não as mãos rastreadas). Se o Quest trocar para rastreamento de mãos,
> é só pegar os controles de novo.

---

## 3. Controles (Quest 3)

### Piolets (padrão)

Você começa com **dois piolets** (machados de gelo de escalada técnica), um em cada mão.

| Ação | Como |
|---|---|
| Cravar o piolet | Segure o **grip** e **golpeie a parede com a ponta** (movimento de martelada, de cima para baixo). Ouviu um *tóc* surdo, sentiu a vibração e voaram lascas? Cravou. |
| Golpe fraco | Se encostar devagar, faz *tim* e não crava: bata com mais força |
| Subir | Com o piolet cravado, **puxe a mão para baixo**: o corpo sobe |
| Tirar o piolet | Solte o grip |
| Pedras marcadas e bordas de platô | Dá para enganchar a ponta do piolet nelas sem golpear |

Funciona em qualquer rocha, gelo ou neve com mais de ~20° de inclinação, então você escolhe a
própria via. A força do golpe muda com a dificuldade (Fácil: leve · Normal: médio · Difícil: forte).
Prefere escalar com as mãos? No menu (**Y**), troque **Ferramenta: Piolets → Mãos**.

### Comandos gerais

| Ação | Como |
|---|---|
| Agarrar a pedra (modo Mãos) | **Grip** (botão lateral) ou **gatilho** – segure para ficar pendurado |
| Subir | Agarrado, **puxe a mão para baixo**: o corpo vai para cima |
| Salto (lunge) | Puxe rápido para baixo e **solte as duas mãos**: você é lançado e pode pegar outra pedra no ar |
| Andar | **Analógico esquerdo** (no chão, platôs e trechos pouco inclinados) |
| Girar | **Analógico direito** (em passos ou suave, muda no menu) |
| Pular | **B** (quando estiver no chão) |
| Magnésio | **A** (mão direita) / **X** (mão esquerda), com a mão solta |
| Menu | **Y** – trocar montanha, dificuldade, recomeçar, voltar ao checkpoint |
| Clicar no menu | Aponte o laser e aperte o **gatilho** |

### O que aparece nas mãos

- **Anel colorido nas costas de cada luva**: energia daquela mão. Verde = cheia, vermelho = acabando.
  Quando está quase no fim, o controle vibra.
- **Piolets** azul (esquerda) e laranja (direita) no modo Piolets.
- **Mancha branca na palma** (modo Mãos): magnésio. Se sumir, a mão cansa mais rápido.
- **Relógio no pulso esquerdo**: montanha, altitude real, quantos metros faltam, tempo e cristais.

---

## 4. Como funciona a escalada

- **Energia**: segurar com uma mão só cansa o dobro. Segure com as duas para descansar um pouco,
  ou fique em pé num platô / no chão para recuperar tudo.
- **Mão escorregou?** A energia acabou. Solte o botão, passe magnésio e agarre de novo.
- **Tipos de pedra**
  - **Bege**: normal.
  - **Azul brilhante**: molhada. Cansa a mão muito mais rápido.
  - **Laranja/marrom**: frágil. Treme e **quebra** pouco depois que você agarra. Passe rápido por ela.
    Ela volta alguns segundos depois.
- **Platôs com bandeirinha**: checkpoints. Suba neles (agarre a borda e puxe) para salvar.
  A bandeira fica verde. Trechos planos onde você consegue ficar em pé também salvam o progresso.
- **Queda**: se cair mais de ~7 m, a tela escurece e você volta ao último checkpoint (conta como queda).
- **Escorregar**: em encostas acima de ~42° você não fica em pé e escorrega. Agarre uma pedra para parar.
- **Cristais azuis**: 4 escondidos um pouco fora da via. Encoste a mão para pegar.
- **Cume**: chegue perto da bandeira laranja no topo. O tempo e o recorde (por dificuldade) ficam salvos.

### Dificuldades

| | Fácil | Normal | Difícil |
|---|---|---|---|
| Distância entre pedras | menor | média | maior |
| Cansaço | lento | médio | rápido |
| Pedras frágeis/molhadas | poucas | algumas | muitas |
| Checkpoints | a cada ~9 m | a cada ~12 m | a cada ~16 m |

**Escalada livre** (no menu): permite agarrar qualquer rocha inclinada, não só as pedras marcadas.
Cansa um pouco mais.

---

## 5. Conforto

- **Túnel de conforto** (ligado por padrão) escurece as bordas da visão quando você anda com o analógico.
- **Giro em passos** (padrão) enjoa menos que o giro suave.
- Se enjoar, pare um pouco. Escalar com as mãos costuma enjoar bem menos do que andar com o analógico.

---

## 6. Problemas comuns

| Problema | Solução |
|---|---|
| Botão “Entrar no VR” cinza | Abra no navegador do Quest e use um endereço **https://** (Opção A ou B). |
| Fica em “Baixando relevo real…” | Verifique o Wi-Fi do Quest. Sem internet o jogo usa uma montanha genérica. |
| Terreno sem foto de satélite (cores lisas) | O servidor de satélite não respondeu. O jogo pinta o terreno sozinho e continua funcionando. |
| Altitude diferente da oficial | Os dados de relevo têm resolução de 10–30 m e arredondam picos finos (ex.: Pão de Açúcar ~305 m nos dados, 396 m oficial). |
| Sem som | Clique em qualquer botão da página antes de entrar no VR. |
| As mãos não aparecem | Pegue os controles (o rastreamento de mãos não é usado). |
| Travou ou ficou lento | Saia do VR, recarregue a página e entre de novo. |

---

## 7. Testar no computador

Abra o mesmo endereço no Chrome/Edge do PC e clique em **Jogar no PC (teste)**.

- Mouse: olhar (clique na tela para travar o mouse) · **Esc** volta ao menu
- **Botão esquerdo / direito do mouse** (ou **Q / E**): mão esquerda / direita agarra a pedra na mira
  ou crava o piolet na parede da mira (até ~1,3 m)
- **W A S D**: andar; agarrado, puxa o corpo pela parede
- **Espaço**: pular / lunge · **C**: magnésio · **R**: voltar ao checkpoint

Para rodar no próprio PC: na pasta `cume-vr`, rode `python3 -m http.server 8000` e abra
`http://localhost:8000`.

---

## 8. Créditos dos dados

- Relevo: AWS Terrain Tiles / Mapzen (SRTM, GMTED, USGS 3DEP, EU-DEM, ETOPO1 e outros).
- Satélite: Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH
  (Contains modified Copernicus Sentinel data), licença CC BY-NC-SA 4.0 (uso não comercial).
- Motor 3D: three.js (licença MIT, em `lib/`).
- Texturas de rocha, neve e grama e o modelo 3D de pedra: Poly Haven (https://polyhaven.com), licença CC0.
  O modelo de pedra foi simplificado para rodar leve no Quest.
