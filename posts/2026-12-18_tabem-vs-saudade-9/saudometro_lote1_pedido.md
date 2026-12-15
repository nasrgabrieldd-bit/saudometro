# Saudômetro — Lote 1 · Pedido de imagens para o Codex

**Anexos que acompanham este pedido (use como referência):**
- `fundo_01.png` = `capa.png` (clima, cor e tipografia do estilo).
- `telas-app/01…06.png` = **prints reais do app** (390×844 @2x, dados fictícios: Bia e Léo).
- `capi_oi.webp` e as outras poses = a Capi 3D oficial (só para você ver o estilo; **não redesenhar**).

## 0. Regra de ouro: a interface do app NUNCA é redesenhada
As telas do app entram no vídeo **como os prints reais, sem nenhuma alteração**. O Codex **não redesenha, não "melhora", não reescreve texto e não inventa telas**. O trabalho do Codex é o **cenário em volta**: celular, mão, papel de dossiê, adesivos, setas e elementos decorativos. Onde o print vai entrar, a janela deve ser **transparente (alfa 0)**.

Proporção exata da janela da tela: **390 × 844** (≈ 0,462). Cantos arredondados de celular moderno, sem notch de marca.

## 1. Como é o app (descrição exata para você entender e combinar com o cenário)
Versão mobile, modo claro, Modo Casal. Os prints são a fonte da verdade; esta descrição só explica.

**Visual geral**
- Fundo da tela: cinza-lavanda claro **#F3F2F7**. Cartões brancos, cantos muito arredondados (~26 px), sombra suave.
- Cor de ação: rosa Saudade **#D62C55**–#D63A62 (botões de pílula cheios, aba ativa). Texto principal: tinta **#1A1730**; texto secundário cinza-roxo.
- Títulos em **Bricolage Grotesque** (grossos, bem compactos); texto em **DM Sans**. Emojis coloridos grandes dentro dos cartões.
- Topo: "Bom dia" pequeno + **nome da pessoa grande**; à direita, um botão redondo com lua (tema) e um avatar redondo rosa-claro com a inicial.
- **Menu inferior fixo com 7 ícones de linha:** Hoje (casa), Encontros (calendário), Humor (coração), Recados (envelope), Estante (livro), Lojinha (sacola), Ajustes (engrenagem). A aba ativa vira uma **pílula rosa com ícone branco + nome**.

**Telas (arquivo → o que mostra)**
1. `01_hoje_humor-e-saudade.png` — **Hoje.** Faixa amarela de dica ("Léo andou numa semana mais estressada. Capricha no carinho hoje"). Cartão rosado **"Como vocês estão hoje"** com dois cartões brancos: *Feliz* (Você, com Léo: Apaixonada) e *Cansado* (Léo, com você: Com saudade). Abaixo, **termômetro de saudade**: duas barras (Você 6 — "Já tô contando as horas"; Léo 9 — "Quase pegando um ônibus"), botão rosa **"Mudar meu humor"** e botão de texto "Marcar saudade".
2. `02_humor.png` — **Humor.** "Humor de Léo hoje" (Comigo: Com saudade · Em geral: Cansado · "Pouquinho"), depois "Como você está?" e "Como você está com Léo hoje?" com cartões de emoji selecionáveis (selecionado = borda rosa + fundo rosa-claro).
3. `03_recados-e-desafio.png` — **Recados.** "Desafio do dia (+1 moeda)" com a pergunta entre aspas, caixa de resposta e botão rosa **Responder**; seção "Recadinho fofo" com botão rosa **Mandar recadinho**; atalhos (Desafio do dia, Cápsula do tempo).
4. `04_encontros.png` — **Encontros.** "Dezembro de 2026", cartão "0/2 encontros aconteceram", botão **+ Encontro**, botões Data especial / Evento e calendário mensal com o dia de hoje em pílula rosa.
5. `05_lojinha.png` — **Lojinha.** "Seu saldo" com moeda amarela, abas Mimos/Jogos/Pendentes/Histórico, cartão de destaque com a Capi e lista de mimos com preço em moedas.
6. `06_perfil.png` — **Ajustes/Perfil.**

## 2. O que gerar (todas as imagens SEM texto escrito, sem tela de app desenhada)
Regras gerais: **sem texto**; **sem a Capi** (nós a colocamos); **sem rosto/pessoa real** (mão e silhueta sem rosto são ok); sem marcas, logos ou personagens de terceiros; clima fofo e leve, 18+.
Formatos: `g00_abertura` 1080×1920 **sem alfa**; `CENA` 1000×1250 **com alfa**; `RECORTE` lado maior 1400 px **com alfa**.

### Paleta
Rosa Saudade #D63A62 · Violeta Turma #7A4DFF · Caramelo #D9AB7C · Lavanda #E9E6FD · Creme #FFF5EB · Tinta #1A1730 · Ouro #FFD24D.

### Estilo do quadro: "Dossiê" (estilo 29 · retícula/halftone)
Papel de arquivo impresso em **retícula de pontos**, duas tintas (rosa + tinta) sobre creme, textura leve de papel, pasta caramelo, fita adesiva, clipes e carimbos. Clima de "caso investigado", mas fofo. Veja `fundo_01.png`.

### Lista de arquivos — vídeo `sm_reels_001` (sex 18/12/2026)
| Arquivo | Formato | Descrição |
|---|---|---|
| `sm001_g00_abertura.png` | 1080×1920, sem alfa | Papel creme, retícula rosa nas bordas, grande vazio central (área segura 1080×1350). |
| `sm001_cena1_pasta.png` | 1000×1250, alfa | Pasta de arquivo aberta em caramelo, clipe, vazia por dentro, vista de cima. |
| `sm001_cena2_carimbo.png` | 1000×1250, alfa | Moldura de carimbo retangular rosa, tinta irregular, **vazia por dentro**, levemente inclinada. |
| `sm001_cena3_celular_reto.png` | 1000×1250, alfa | Celular genérico (sem marca) **de frente**, em retícula/tinta, **janela da tela transparente 390:844**, sombra de papel recortado. |
| `sm001_cena3_celular_mao.png` | 1000×1250, alfa | Uma **mão sem rosto** segurando o celular genérico levemente inclinado; janela da tela transparente 390:844. |
| `sm001_cena4_lupa.png` | 1000×1250, alfa | Lupa em retícula rosa com vidro transparente (vai passear sobre a tela do app). |
| `sm001_recorte_seta.png` | lado maior 1400, alfa | Seta desenhada à mão em rosa, estilo marcação de dossiê. |
| `sm001_recorte_circulo.png` | lado maior 1400, alfa | Círculo de caneta vermelha irregular, vazado no meio (para marcar o termômetro do app). |
| `sm001_recorte_fita.png` | lado maior 1400, alfa | 4 pedaços de fita adesiva em halftone, isolados. |
| `sm001_recorte_clipes.png` | lado maior 1400, alfa | 2 clipes e 1 grampo isolados. |
| `sm001_recorte_termometro.png` | lado maior 1400, alfa | Termômetro de saudade decorativo (barra vazia, estilo halftone rosa), **sem números e sem texto**. |

Estes mesmos elementos serão reaproveitados nos próximos vídeos (carimbos, fitas, celular, lupa), por isso entregue limpos e isolados.

## 3. Entrega
Zips `saudometro_imagens_prontas_parte_N_de_M.zip` com os nomes acima e um `STATUS_PRODUCAO.md` dizendo o que saiu e o que ficou pendente. Se alguma imagem sair com letras ou com tela de app desenhada, gere de novo.
