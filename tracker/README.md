# Registro de acessos + dashboard

Cada vez que alguém abre o site, o navegador avisa um Worker da Cloudflare, que grava **IP, país/cidade aproximados, aparelho, página e origem** num banco (D1). Nada disso aparece no site. Você vê tudo em `https://SEU-WORKER.workers.dev/dashboard`, protegido por senha.

O plano gratuito da Cloudflare é mais do que suficiente para este site.

## Instalação (uma vez, ~10 minutos)

Precisa de uma conta gratuita na Cloudflare e do Node.js instalado. Dentro da pasta `tracker/`:

```bash
npm install -g wrangler
wrangler login

# 1) cria o banco e mostra o database_id
wrangler d1 create leticia-hercules-tracker
#    -> copie o database_id e cole em wrangler.toml (no lugar de COLE_AQUI_O_ID_DO_BANCO)

# 2) cria a tabela
wrangler d1 execute leticia-hercules-tracker --remote --file=schema.sql

# 3) define a senha do dashboard (gere uma longa, ex.: openssl rand -hex 24)
wrangler secret put DASHBOARD_TOKEN

# 4) publica
wrangler deploy
```

O último comando mostra a URL do Worker, parecida com
`https://leticia-hercules-tracker.SEU-USUARIO.workers.dev`.

## Ligar o site ao Worker

No `index.html`, procure por `COLE_AQUI_A_URL_DO_WORKER` e troque pela URL acima (sem barra no final). Depois suba o `index.html` para o GitHub. Enquanto o texto original estiver lá, o site simplesmente não registra nada.

## Ver os dados

Abra `https://SEU-WORKER.workers.dev/dashboard` e digite a senha definida no passo 3. O dashboard mostra total de acessos, IPs diferentes, acessos de hoje, gráfico dos últimos 14 dias, tabela por IP e os 50 acessos mais recentes.

## Não contar os seus próprios acessos

Abra o site uma vez com `?semrastro` no final do endereço (`.../leticia-hercules-6-meses/?semrastro`). Aquele aparelho deixa de ser contado.

## Detalhes

- Recarregar a página em menos de 30 segundos não conta de novo para o mesmo IP.
- Só o endereço `https://herculesluiz.github.io` consegue registrar acessos.
- O IP vem do cabeçalho `CF-Connecting-IP` da Cloudflare, então é o IP real do visitante.
- O IP é um dado pessoal pela LGPD. Para um site pessoal como este costuma ser tranquilo, mas vale lembrar que quem visita não é avisado da contagem.
