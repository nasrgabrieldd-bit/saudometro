# Guia de legendas do Saudômetro (Reels/TikTok) · v1, 14/12/2026

Para usar na hora de programar. Complementa a regra da marca (minúsculas, até 2 emojis, "Fale o que sente." no fim) com o que a pesquisa mostrou sobre conversão.

## 1. O que a pesquisa diz (resumo)
- **Só a primeira linha aparece.** No feed, o Instagram mostra só ~125 caracteres antes do "mais". A 1ª linha tem que ganhar o clique sozinha: pergunta, provocação ou benefício.
- **A legenda é busca.** O Instagram e o TikTok leem a legenda (e o texto falado e o da tela) para decidir em que buscas o vídeo aparece. Escreva com as palavras que as pessoas digitam ("app pra casal", "namoro à distância", "jogo online com amigos"), de forma natural e sem empilhar palavra-chave.
- **Hashtag virou etiqueta, não alavanca.** O Instagram limitou a **5 hashtags** por post (dez/2025) e diz que poucas e específicas funcionam melhor que muitas e genéricas. Use #saudometro + 2 a 4 específicas.
- **Envio pesa mais que curtida.** Tempo assistido, curtidas e **envios por alcance** são os sinais que mais pesam nos Reels. Toda legenda pede um envio específico ("manda pro seu par", "manda no grupo").
- **Comentário com palavra-chave converte mais que "link na bio".** Marcas e criadores pedem para comentar uma palavra e recebem o link por DM automática. Isso exige uma ferramenta ligada à API oficial do Instagram (o app nativo não faz sozinho). Sem automação, **não prometa DM**: use "link na bio".
- **Parágrafo curto e espaço em branco.** Bloco de texto corrido afasta; blocos de 1 a 2 linhas separados por linha em branco se leem no celular.

## 2. A regra de ouro do Gabriel
**A legenda não repete o vídeo.** O vídeo conta a história; a legenda:
1. puxa conversa com quem assistiu (pergunta ou desafio);
2. acrescenta **uma** informação nova (um recurso ou detalhe que o vídeo não disse, ou uma dica para usar hoje);
3. pede **uma** ação clara.

## 3. Modelo (com o espaçamento exato)
```
[1ª linha · até ~110 caracteres: pergunta/desafio para o público + palavra de busca natural]
[linha em branco]
[1–2 linhas: informação NOVA, que o vídeo não disse]
[linha em branco]
[chamada: 1 ação. "link na bio." + envio específico OU "comenta PALAVRA que a gente te manda o link"]
[linha em branco]
Fale o que sente.
[linha em branco]
#saudometro #específica1 #específica2 #específica3   ← no máximo 5 no total
```
- No Metricool, a linha em branco é `\n\n` no texto. Os posts automáticos que já estão no ar usam isso e mantêm o espaço.
- **Emojis:** até 2 na legenda inteira, em geral 1 na 1ª linha e 1 na chamada.
- **1º comentário (fixar):** use o campo `firstCommentText` do Metricool para uma pergunta que puxe respostas, ou para o passo a passo escrito de instalação. É o lugar do que não coube.
- **Texto alternativo:** descreva o que acontece no vídeo para quem usa leitor de tela (campo `mediaAltText`).
- **TikTok:** mesma estrutura, com a frase de busca logo no começo da 1ª linha ("app pra casal: ...") e as mesmas hashtags. O TikTok aceita legenda mais longa, mas o início é o que pesa.

## 4. Checklist antes de programar
- [ ] A 1ª linha funciona sozinha e **não é a frase do gancho do vídeo**.
- [ ] Existe uma informação nova (não dita no vídeo) e ela é **verdadeira no app de hoje** (conferir no `js/changelog.js`).
- [ ] Há uma ação só; se for comentário com palavra-chave, a automação de DM está ligada.
- [ ] Linhas em branco entre os blocos.
- [ ] No máximo 2 emojis e 5 hashtags; fecha com "Fale o que sente."
- [ ] Nada de preço, "sem anúncios", promessa de resultado, culpa, cobrança ou marca de terceiros.
- [ ] 1º comentário e texto alternativo preenchidos.

## 5. Banco de palavras de busca (use 1 a 2 por legenda, naturalmente)
app pra casal · aplicativo de casal · namoro à distância · perguntas pra casal · o que fazer com o namorado · ideia de date · presente criativo · aniversário de namoro · app pra amigos · jogo online com amigos · stop online · grupo de amigos · retrospectiva de leitura · meta de leitura · cápsula do tempo · como instalar app

## 6. Hashtags específicas por tema (escolha 2 a 4 + #saudometro)
- **casal:** #casal #namoro #appparacasal #relacionamento
- **distância:** #namoroadistancia #namoroadistância
- **turma:** #amigos #grupodeamigos #turma
- **jogos:** #stop #jogosonline
- **leitura:** #leitura #livros #booktokbrasil
- **datas:** #anonovo #aniversariodenamoro

## Fontes
Sendible e Agorapulse (corte em ~125 caracteres); Later, Shopify e Hootsuite (SEO no Instagram); Social Media Today e Business Today (limite de 5 hashtags, dez/2025); Buffer e Social Media Today (sinais de ranking segundo Mosseri); Hootsuite, ManyChat e SocialPilot (comentário com palavra-chave e DM automática); SocialPilot e CapCut (palavras-chave na legenda do TikTok).
