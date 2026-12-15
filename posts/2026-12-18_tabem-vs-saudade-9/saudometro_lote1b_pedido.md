# Saudômetro — Lote 1b · Pedido de imagem para o Codex (correção)

Mesmo estilo do Lote 1 (dossiê em retícula, creme #FFF5EB, rosa #D63A62, tinta #1A1730, traço de contorno escuro, retícula visível). Sem texto, sem marcas, sem personagens, **sem a Capi** e **sem nenhuma interface de app**.

## O que deu errado no `sm001_cena3_celular_mao.png`
A janela transparente da tela ficou **deslocada** em relação à tela desenhada: sobra uma faixa creme opaca à esquerda e embaixo, e do lado direito o recorte invade a borda escura do aparelho. Quando o print do app entra por baixo, ele parece "fora do celular".

## Arquivo pedido

| Arquivo | Tamanho | Fundo | Descrição |
|---|---|---|---|
| `sm001_cena3_celular_mao_v2.png` | 1000×1250 | PNG com alfa | Mão ilustrada (mesmo traço e manga rosa da versão anterior) segurando um celular genérico, levemente inclinado (no máximo 10°), **de frente, sem perspectiva**. |

### Regras da tela (o mais importante)
1. A tela é **um único recorte 100% transparente (alfa 0)**, do vidro inteiro até a borda interna preta do aparelho. **Nada opaco dentro da tela**: sem faixa creme, sem reflexo, sem brilho, sem sombra, sem notch.
2. Proporção exata da tela: **390 × 844** (0,462), retângulo com cantos arredondados (raio ~6% da largura), só girado (sem trapézio).
3. Tamanho da tela: altura entre **820 e 900 px** dentro da imagem de 1000×1250.
4. A borda preta interna precisa contornar a tela **inteira**, com a mesma espessura nos 4 lados; o recorte não pode encostar nem invadir a borda.
5. Os dedos podem passar **por cima da borda do aparelho**, mas **nunca por cima da tela**.

### Entrega
Zip `saudometro_imagens_prontas_lote1b.zip` com o PNG e um `STATUS_PRODUCAO.md` dizendo tamanho, ângulo de giro e a caixa (x, y, largura, altura) da tela transparente.

---

## Arquivo 2 · Capi cansada (pedido do Gabriel, exceção à regra de "não gerar a Capi")

**Anexe as 12 poses oficiais** (`img/capi/*.webp`: apaixonada, oi, festa, gamer, leitura, pipoca, mochila, cafe, laptop, fitness, brava, thug) e o ícone `icons/capi-capa.png`. Elas são a referência obrigatória: a personagem tem que ser **a mesma**, só muda a expressão e a pose.

| Arquivo | Tamanho | Fundo | Descrição |
|---|---|---|---|
| `capi_cansada.png` | 1600×1600 (a Capi ocupando ~80% da altura) | PNG com alfa, sem sombra cortada | A Capi 3D sentada, **cansada/sonolenta**: olhos semicerrados com olheira leve, bocejo pequeno ou boca reta, ombros caídos, corpo um pouco inclinado para o lado, uma patinha esfregando o olho. |

### Não pode mudar (conferir com as referências)
- Mesmo estilo 3D (pelo macio, luz suave de estúdio), mesmas proporções (cabeça grande, corpo redondo, patas curtas), mesma cor de pelo caramelo e focinho marrom.
- **Coração rosa na testa**, mesmo formato e posição.
- **Cachecol rosa** com coração claro na frente, igual às poses `brava`, `cafe` e `oi`.
- Sem objetos novos, sem texto, sem fundo, sem óculos, sem chapéu.
- Expressão de cansaço **fofo**, nunca triste, doente ou com lágrima.

### Entrega
No mesmo zip do lote 1b, com uma linha no `STATUS_PRODUCAO.md`. Eu confiro lado a lado com as poses oficiais antes de usar; se algo destoar (coração, cachecol, proporção), volta para ajuste.
