# Saudômetro — Lote 2 · Pedido de imagens para o Codex (15 vídeos)

**Anexe a este pedido:**
- `fundo_01.png` = `posts/2026-12-18_tabem-vs-saudade-9/video/assets/codex_v2/sm001_g00_abertura.png`: o estilo é o mesmo do Lote 1.
- As artes do Lote 1 (`sm001_*`) como referência de traço, retícula e cor.
- **Para as poses novas da Capi:** as 12 poses oficiais `img/capi/*.webp` e `icons/capi-capa.png`.

## Estilo (igual ao Lote 1)
- Dossiê/colagem em **retícula (halftone)** visível.
- Traço de contorno escuro (tinta #1A1730) e papel creme #FFF5EB.
- Rosa Saudade #D63A62 (casal), Violeta Turma #7A4DFF (turma), Caramelo #D9AB7C, Lavanda #E9E6FD, Ouro #FFD24D.

## Regras de ouro (valem para todos os arquivos)
1. **Sem texto, letras, números ou logotipos** em nenhuma imagem. Todo texto entra depois, por código.
2. **Sem a interface do app Saudômetro.** Os prints reais entram por baixo das janelas transparentes.
3. **Sem marcas, personagens ou produtos de terceiros:** nada de logo de navegador, loja de apps, rede social, baralho conhecido ou capa de livro real. Pessoas só desenhadas, de costas ou sem rosto definido.
4. **Formatos:**
   - `FUNDO`: 1080×1920, PNG sem alfa, centro livre.
   - `CENA`: 1000×1250, PNG com alfa.
   - `RECORTE`: lado maior de 1400 px, PNG com alfa. Várias peças podem vir no mesmo arquivo, desde que separadas por espaço transparente.
   - `TELA`: 780×1688, PNG sem alfa. É uma ilustração que entra dentro do celular.
5. **Celulares (lição do Lote 1):** a tela é **um único recorte 100% transparente**, proporção **390:844**, de frente, sem perspectiva, sem faixa creme, sem reflexo, sem notch. A borda preta interna contorna a tela inteira, com a mesma espessura nos 4 lados. Dedos podem cobrir a borda do aparelho, nunca a tela.
6. Peças que vão **se mexer separadas** (ponteiro, roda da roleta, tampa) vêm em **arquivos ou peças separadas**, já recortadas.

---

## A. Kit compartilhado (serve a vários vídeos)

| Arquivo | Tipo | Descrição | Usado em |
|---|---|---|---|
| `sm2_fundo_turma.png` | FUNDO | Igual ao `fundo_01`, mas com retícula **violeta** nas bordas e centro creme-lavanda livre | v04 v06 v09 v10 v11 |
| `sm2_fundo_tutorial.png` | FUNDO | Papel creme **quadriculado** bem leve, retícula rosa só nos cantos, centro livre | v01 v08 v13 v15 |
| `sm2_celular_reto_violeta.png` | CENA | O mesmo celular reto do Lote 1 (`sm001_cena3_celular_reto`), com a capinha **violeta**. Regras de tela do item 5 | turma |
| `sm2_recorte_cadeado.png` | RECORTE | 2 peças: cadeado **fechado** e o mesmo cadeado **aberto** (rosa, contorno escuro, buraco da chave em formato de coração) | v02 v03 v05 v11 |
| `sm2_recorte_moedas.png` | RECORTE | 1 pilha de moedas + 4 moedas soltas em ângulos diferentes, ouro #FFD24D, **sem cifrão nem símbolo** (no máximo um coraçãozinho em relevo) | v02 v08 |
| `sm2_recorte_estrelas.png` | RECORTE | 5 estrelas cheias ouro + 2 estrelas só contorno, levemente tortas, estilo adesivo | v04 v12 |
| `sm2_recorte_confete.png` | RECORTE | 12 confetes e 4 serpentinas soltos (rosa, violeta, ouro), em retícula | v05 v07 v11 |
| `sm2_recorte_fogos.png` | RECORTE | 3 explosões de fogos de artifício em retícula (rosa, violeta, ouro) | v11 |
| `sm2_recorte_rabiscos.png` | RECORTE | Linhas de movimento/velocidade e 3 rabiscos de "agitação" (traço de caneta rosa e tinta) | v03 v06 |
| `sm2_recorte_dedo.png` | RECORTE | Mão com o dedo indicador tocando (vista de cima, mesmo traço da mão do Lote 1, manga rosa) | v01 v02 |
| `sm2_recorte_envelope.png` | RECORTE | 2 peças: envelope **lacrado** com selo de coração e o **mesmo envelope aberto** | v05 |
| `sm2_cena_relogio.png` + `sm2_recorte_ponteiros.png` | CENA + RECORTE | Relógio/cronômetro de mesa grande com **mostrador em branco** (sem números) e o ponteiro **separado** (2 ponteiros: grande e pequeno) | v02 v07 v12 v13 |

## B. Por vídeo

| Vídeo | Arquivo | Tipo | Descrição |
|---|---|---|---|
| v01 instalar | `sm2_v01_prateleira.png` | CENA | Prateleira de madeira **vazia** de "loja", com etiquetas de preço em branco penduradas |
| v01 | `sm2_v01_tela_navegador_a.png` | TELA | Navegador **genérico** de celular: barra de endereço vazia no topo e, no canto superior direito, o botão de **três pontinhos verticais** em destaque (círculo rosa em volta). Conteúdo da página: blocos cinza-lavanda vazios |
| v01 | `sm2_v01_tela_navegador_b.png` | TELA | Mesmo navegador com um **menu aberto** de 5 linhas vazias (sem texto); a 2ª linha destacada em rosa com um ícone de "celular com seta para baixo" |
| v01 | `sm2_v01_tela_compartilhar_a.png` | TELA | Navegador genérico com **barra inferior** e o ícone de **quadrado com seta para cima** em destaque (círculo rosa) |
| v01 | `sm2_v01_tela_compartilhar_b.png` | TELA | Folha de opções subindo de baixo, 5 linhas vazias; uma linha destacada com ícone de **quadrado com "+"** |
| v01 | `sm2_v01_tela_inicial.png` | TELA | Tela inicial genérica: grade 4×5 de ícones coloridos **sem símbolos** (só cores e cantos arredondados), papel de parede lavanda, e **um espaço vazio** na 3ª linha (onde entra o ícone do Saudômetro) |
| v04 rolê | `sm2_v04_calendario.png` + `sm2_v04_folhas.png` | CENA + RECORTE | Calendário de parede de papel (folhas **sem números**) e 6 folhas soltas arrancadas, para voarem |
| v04 v12 | `sm2_roleta_roda.png` + `sm2_roleta_suporte.png` | RECORTE + RECORTE | Roda de roleta de papel com 8 fatias (rosa, violeta, caramelo, lavanda, alternadas), **sem texto**, centro com coração; **suporte com ponteiro** separado |
| v05 aniversário | `sm2_v05_mapa.png` | CENA | Mapa de papel **genérico** (costa e estradas inventadas, nenhum país reconhecível), 2 alfinetes (rosa e violeta) e linha tracejada entre eles |
| v06 jogos | `sm2_v06_cartas_dado.png` | RECORTE | 5 cartas de baralho **genéricas** (cores lisas com uma forma simples: coração, estrela, círculo; **sem números, letras ou marcas**) + 1 dado de pontinhos |
| v07 distância | `sm2_v07_relogios.png` | CENA | Dois relógios de parede lado a lado (um rosa, um violeta) com mostrador sem números e ponteiros em horários opostos (um de dia com sol, outro de noite com lua) |
| v07 | `sm2_v07_bateria.png` | RECORTE | 2 peças: bateria **vazia** (contorno, para eu encher por código) e um raio |
| v09 turma | `sm2_v09_fotos.png` | RECORTE | 4 "fotos polaroid" ilustradas, **sem texto**: praia ao pôr do sol, pizza na mesa, grupo desenhado **de costas** num show genérico, cachorro de óculos. Para o feed fictício da turma |
| v11 cápsula | `sm2_v11_capsula.png` | CENA | Potinho/cápsula do tempo de vidro com tampa, fita de cetim rosa e etiqueta **em branco**; bilhetinhos dobrados dentro |
| v14 testadores | `sm2_v14_cartaz.png` | CENA | Cartaz de papel envelhecido de "procura-se", preso com fita nos cantos, com **área central em branco** (o texto entra por código) |
| v15 leitura | `sm2_v15_pilha_livros.png` | CENA | Pilha de 7 livros com lombadas **sem texto** (cores da marca), um deles inclinado caindo |
| v15 | `sm2_v15_capas.png` | RECORTE | 6 capas de livro **fictícias** (frente), ilustradas, **sem texto**: floresta, lua, xícara, mar, cidade à noite, flores. Para a Estante fictícia |

## C. Capi — poses novas (exceção pedida pelo Gabriel)
Mesma regra do Lote 1b: **anexe as 12 poses oficiais** e mantenha a personagem **idêntica**. Só mudam a pose e a expressão: mesmo 3D de pelo macio, mesmas proporções, **coração rosa na testa** e **cachecol rosa** com coração claro. Sem texto e sem fundo. 1600×1600 com alfa.

| Arquivo | Pose | Usado em |
|---|---|---|
| `capi_cansada.png` | (já pedida no lote 1b) sentada, olhos semicerrados, bocejo pequeno, ombros caídos | v10 v13 |
| `capi_detetive.png` | Segurando uma **lupa** perto do olho, sobrancelha levantada, curiosa (sem chapéu nem roupa nova) | v03 v13 |
| `capi_placa.png` | Em pé, segurando com as duas patas uma **placa de papel em branco** acima da cabeça, sorrindo | v14 |

## Entrega
- Zips `saudometro_imagens_prontas_lote2_parte_N_de_M.zip`, com no máximo 15 arquivos cada.
- `STATUS_PRODUCAO.md` com uma linha por arquivo: tamanho, alfa sim/não e, para celulares, a caixa (x, y, largura, altura) da tela transparente.
- Se algum item não puder ser feito (por exemplo, a pose da Capi destoar das referências), marque como pendente e siga com os outros.
