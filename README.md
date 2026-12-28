# Front-end do sistema de orçamentos

HTML, CSS e JavaScript puro, sem framework e sem build.

## Estrutura

```
login.html          tela de login
cadastro.html       "Criar conta grátis" (empresa nova em teste)
esqueci-senha.html  "Esqueci minha senha" (pede o link por e-mail)
redefinir-senha.html  cria a nova senha a partir do link do e-mail
termos.html         termos de uso e privacidade (MODELO: revise antes de publicar)
index.html          sistema (menu e seções por perfil)
css/style.css
js/config.js        ENDEREÇO DA API: ajuste aqui
js/api.js           comunicação com a API e sessão
js/ui.js            formatação, tabelas, janelas, cálculo
js/app.js           menu, rotas e permissões de tela
js/login.js
js/cadastro.js
js/secoes/          uma tela por arquivo: painel, ordens de serviço, orçamentos, clientes,
                    peças, relatórios, usuários, configurações, minha conta,
                    assinatura (planos da Kiwify) e empresas (super admin)
```

## Rodar no computador

1. Suba a API (veja o README da API). Ela roda em `http://localhost:8080`.
2. Sirva esta pasta na porta 5500. Por exemplo, com a extensão Live Server do VS Code, ou com:
   `python -m http.server 5500`
3. Abra `http://localhost:5500/login.html`.

Abrir o arquivo direto (`file://`) não funciona, porque o navegador bloqueia as chamadas à API.

## Publicar

1. Em `js/config.js`, troque `API_URL` pelo endereço público da API (com `https://`).
2. Em `login.html` e `index.html`, na linha `Content-Security-Policy`, o trecho `connect-src`
   já aceita qualquer endereço `https:`. Para ficar mais restrito, troque `https:` pelo endereço
   da sua API e por `https://viacep.com.br` (busca de CEP).
3. Publique a pasta no Netlify Drop, GitHub Pages, Vercel ou Cloudflare Pages.
4. Na API, coloque o endereço do site na variável `CORS_ORIGENS`.

## Segurança no navegador

- O token fica no `sessionStorage`: some ao fechar a aba e não vai para outros sites.
- Todo texto vindo do banco passa por escape antes de ir para a tela (proteção contra XSS).
- Política de conteúdo (CSP): só scripts e estilos do próprio site, sem código embutido no HTML.
- A sessão termina sozinha quando o token vence, e qualquer resposta 401 da API manda de volta ao login.
- Os menus escondidos por perfil são só visuais. Quem bloqueia de fato é a API.
