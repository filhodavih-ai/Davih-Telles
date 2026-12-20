> **Novo: [Femboy Closet](closet/) – monte o look do seu personagem em VR (Quest) ou no navegador.** Manual em [`closet/MANUAL.md`](closet/MANUAL.md).

> **Novo: [Bicharada](bicho/) – pega-pega com os braços, em VR (Quest) ou 2D.** Manual em [`bicho/MANUAL.md`](bicho/MANUAL.md).

> **Novo: [Subida](subida-vr/) – escalada de formas em VR para Meta Quest 3.**
> Manual em [`subida-vr/MANUAL.md`](subida-vr/MANUAL.md).

# Pintura VR 🎨

Jogo de pintura em realidade virtual para **Meta Quest 2**, feito em **Godot 4.3**.

Você está num estúdio ao ar livre com:
- um **cavalete** com tela grande, uma **tela pequena** e um **mural gigante**;
- uma **paleta** na mão esquerda (12 cores + bolinha arco-íris);
- um **pincel** na mão direita;
- **bolas de tinta** para arremessar e fazer respingos no mural;
- **fitas 3D** que você pinta flutuando no ar.

| Visão do jogador | Estúdio inteiro |
|---|---|
| ![](docs/screenshots/1.png) | ![](docs/screenshots/2.png) |
| ![](docs/screenshots/3.png) | ![](docs/screenshots/4.png) |

## Controles no Quest 2

| Ação | Como |
|---|---|
| Pegar tinta | Encoste a ponta do pincel numa cor da paleta |
| Modo arco-íris | Encoste na bolinha colorida do centro da paleta |
| Pintar na tela | Encoste o pincel na tela (empurrar mais = traço mais grosso) |
| Pintar no ar (3D) | Segure o **gatilho direito** e mexa a mão |
| Arremessar tinta | Aperte o **grip direito**, balance a mão e solte |
| Tamanho do pincel | **Analógico direito** para cima/baixo |
| Desfazer | **A** |
| Salvar pinturas (PNG) | **B** |
| Limpar tudo | **X** |
| Girar | **Analógico esquerdo** para os lados |

## Testar no PC (sem headset)

Abra o projeto no Godot 4.3 e aperte **F5**. Sem headset ele abre em modo PC:
mouse esquerdo pinta, mouse direito arremessa tinta, teclas 1–9/0 trocam a cor,
R = arco-íris, Z = desfazer, C = limpar, S = salvar, roda = tamanho, setas = olhar.

## Instalar no Quest 2

### Opção A – Quest Link / Air Link (mais fácil)
1. Conecte o Quest no PC com **Quest Link** (cabo) ou **Air Link**.
2. No app Meta Quest Link do PC, ative *OpenXR Runtime* (Settings → General).
3. Abra o projeto no Godot e aperte **F5**. O jogo abre direto no headset.

### Opção B – APK instalado no headset (roda sem PC)
1. Ative o **modo desenvolvedor** do Quest (app Meta Horizon no celular).
2. No Godot: *Editor → Editor Settings → Export → Android*: configure o Android SDK e o JDK 17
   (o jeito fácil é instalar o Android Studio).
3. *Project → Install Android Build Template*.
4. *AssetLib* → procure **Godot OpenXR Vendors** → instale e ative em *Project Settings → Plugins*.
5. *Project → Export → Add → Android*:
   - *Gradle Build → Use Gradle Build*: ✅
   - *XR Features → XR Mode*: **OpenXR**
   - *XR Features → Enable Meta Plugin*: ✅
6. Ligue o Quest no USB, aceite a permissão de depuração e clique no ícone do Android (Remote Deploy) no topo do editor.
   O jogo aparece em *Biblioteca → Fontes desconhecidas*.

## Estrutura

```
project.godot          configuração (OpenXR ligado, renderizador Compatibility p/ Quest)
main.tscn              cena principal
scripts/main.gd        cenário, mãos, paleta, controles, modo PC e modo demo
scripts/paint_canvas.gd  telas de pintura (pincel, linhas, respingos, desfazer)
scripts/air_stroke.gd    fitas 3D no ar
scripts/paint_ball.gd    bolas de tinta arremessadas
```

Gerar as imagens de demonstração:
`godot --path . --xr-mode off -- --demo --shot=1 --out=$PWD/foto.png` (shots 1 a 4).
