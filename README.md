# Letícia & Hércules — 6 meses 💛

Site comemorativo de 6 meses de namoro, feito com HTML, CSS e JS puros — um único arquivo, sem dependências de build.

## O que tem no site

- Foto do casal em tela cheia (embutida direto no HTML, em base64 — nenhum arquivo externo de imagem é necessário)
- Carta romântica
- Música tocando automaticamente ("Irmão da Lua, Amigo das Estrelas" — Zezé Di Camargo & Luciano, via YouTube)
- Totalmente responsivo, testado para Safari e Chrome em dispositivos móveis

## Como publicar gratuitamente (GitHub Pages)

1. Depois de subir este repositório no GitHub, vá em **Settings → Pages**
2. Em **Source**, selecione a branch `main` e a pasta `/ (root)`
3. Clique em **Save**
4. Em alguns minutos, o site estará no ar em:
   `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`

## Como editar

Todo o conteúdo está em `index.html`:

- **Texto da carta** → procure por `<div class="letter-body">`
- **Data do namoro** → procure por `hero-eyebrow` e `closing-sub`
- **Música** → procure por `videoId: 'n7RoCG6O0Ew'` (troque pelo ID de outro vídeo do YouTube se quiser mudar a música, e `start: 95` define em qual segundo ela começa)
- **Cores** → estão centralizadas nas variáveis CSS no topo do `<style>`, em `:root`

## Rodando localmente

Basta abrir o `index.html` direto no navegador — não precisa de servidor nem de instalação.
