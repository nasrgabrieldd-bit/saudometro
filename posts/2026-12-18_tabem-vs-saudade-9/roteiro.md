# Reels 1 — "tô bem" vs saudade 9

- **Data/dia:** sexta, 18/12/2026 (rascunho, nada agendado)
- **Duração:** 18 s · **Formato:** 1080×1920 (texto importante dentro da área central 1080×1350)
- **Pilar:** Coisa de casal · **Estilo visual:** 29 Dossiê em retícula (halftone), ver `saudometro_lote1_pedido.md`
- **Voz `{{REELS_VOZ}}`:** proposta = só texto na tela, sem narração (ainda precisa de confirmação)
- **Áudio:** sem música; só efeitos curtos (clique de carimbo, "pop" de mensagem, "tic" do termômetro). Nada de áudio de terceiros.
- **Chamada única:** "manda pro seu par"
- **Dados:** nomes e números fictícios (Bia e Léo, humor Cansado, saudade 9 de 10)

| # | Tempo | Cena | Texto na tela |
|---|-------|------|---------------|
| 1 | 0–2 s | **Gancho.** Fundo de dossiê, pasta cai na tela, carimbo "CASO Nº 1" bate. Capi (oi) espia pela pasta. | ele disse: "tô bem." |
| 2 | 2–5 s | Conversa recriada: Bia "tudo certo?" → Léo "tô bem". Selo "evidência A". | evidência A |
| 3 | 5–9 s | Tela REAL do app (print `telas-app/01_hoje_humor-e-saudade.png`): card "Como vocês estão hoje" com Léo **Cansado**, "com você: Com saudade". Capi brava de mentirinha ao lado. | evidência B: o humor do dia dele: cansado |
| 4 | 9–13 s | Zoom no termômetro do mesmo print: barra do Léo sobe até **9** ("Quase pegando um ônibus"). Capi apaixonada. | e a saudade dele: 9 de 10 |
| 5 | 13–16 s | Tela real de Recados (`03_recados-e-desafio.png`): Bia toca em "Mandar recadinho" e escreve "quer falar disso? sem pressa." Carimbo "CASO ABERTO PRA CONVERSA". | ninguém cobrou nada. só abriu a conversa. |
| 6 | 16–18 s | Logo Saudômetro (rosa) + assinatura. | manda pro seu par · Fale o que sente. |

## Telas reais do app
Prints em `telas-app/` (390×844 @2x, dados fictícios: Bia e Léo). Entram no vídeo SEM alteração; o Codex só faz a moldura/cenário em volta. Para refazer os prints: `harness/` desta pasta (mock do banco + Playwright).

## Regras checadas
Ri da situação, nunca da pessoa · sem culpa/cobrança · sem promessa de resultado · sem "sem anúncios" · sem preço · só Capi 3D oficial (poses `oi`, `brava`, `apaixonada` de `img/capi/`) · sem marca/música de terceiros.

## Pendências
- `{{REELS_VOZ}}`: confirmar "só texto na tela".
- `{{TIKTOK_HANDLE}}`: vazio (versão TikTok só depois).
- As imagens da Capi no repo são pequenas (~260×300 px): para vídeo 1080×1920 precisa de versões em alta resolução.

## Montagem (v1, 14/12)
- Arquivo: `video/reels1_tabem-vs-saudade-9.mp4` (1080×1920, 30 fps, 18 s, H.264 + AAC). Prancha: `video/prancha_reels1.jpg`.
- Animação: `video/reels1.html` (cada quadro é função do tempo `render(t)`); render com Playwright em JPEG → ffmpeg. Efeitos sonoros sintetizados por `video/sfx.py` (originais, sem música).
- Arte do Codex: pacote v2 em `video/assets/codex_v2/` (11 de 11; a v1 foi descartada). Fitas e clipes recortados em peças avulsas em `video/assets/`.
- Prints reais sem alteração: o 01 entra no celular reto (janela 0,461 ≈ 390:844); o 03 entra inteiro no celular na mão, só girado 9,5° para acompanhar a mão, com o fundo do app (#F3F2F7) nas sobras laterais.
- Diferenças do roteiro: na cena 4 a barra do app não é animada (seria mexer no print); a lupa amplia o próprio print no "9" e um termômetro decorativo do Codex sobe até 9 com contador. Na cena 5 o texto não é digitado no print: a seta e o toque indicam "Mandar recadinho" e o recado aparece num bilhete de papel.
- Capi: poses oficiais `oi`, `brava`, `apaixonada` a ~1,1–1,2× do tamanho original (ainda são as de ~260 px). Final usa o ícone oficial do app (`icons/icon.png`, Capi de Natal).
