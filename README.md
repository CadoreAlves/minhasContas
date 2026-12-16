# Minhas contas

Controle de contas do mês: tetos de gasto no início, contas do mês, gastos, visão do ano e ajustes. HTML, CSS e JavaScript puros, sem etapa de build. A interface fica no GitHub Pages; login e dados ficam no Firebase.

> **Nunca coloque seus valores neste repositório.** Ele é público. Backups e históricos já estão no `.gitignore`, mas o envio pelo site do GitHub não respeita esse arquivo.

## 1. Criar o banco e o login (Firebase)

1. Em [console.firebase.google.com](https://console.firebase.google.com), crie um projeto. Pode deixar o Google Analytics desligado e ficar no plano gratuito (Spark).
2. **Authentication > Sign-in method**: ative **Google**.
3. **Firestore Database > Create database**: escolha a região `southamerica-east1` (São Paulo) e o **modo de produção**.
4. Na aba **Rules** do Firestore, apague o que estiver lá, cole o conteúdo de `firestore.rules`, troque `SEU_EMAIL@gmail.com` pelo seu e-mail e clique em **Publish**. É esta etapa que protege os dados. O e-mail fica só no console, não precisa ir para o repositório.
5. **Project settings > Your apps > Web (`</>`)**: registre um app e copie o `firebaseConfig`.
6. Cole esses dados em `js/config.js`, no lugar de `null`.

A `apiKey` pode ficar pública: ela só identifica o projeto.

## 2. Publicar (GitHub Pages)

1. Crie um repositório público e envie todos os arquivos desta pasta, com `index.html` na raiz.
2. **Settings > Pages > Deploy from a branch**: escolha `main` e `/ (root)`.
3. No Firebase, em **Authentication > Settings > Authorized domains**, adicione `SEU_USUARIO.github.io`.
4. Abra `https://SEU_USUARIO.github.io/NOME_DO_REPOSITORIO/` e entre com o Google.

## 3. Trazer o histórico

Em **Ajustes > Importar**, escolha o seu arquivo de histórico ou de backup. Para os gastos, importe em **Gastos** o extrato da conta (OFX de qualquer banco ou CSV do Inter). Importe também as faturas do cartão: OFX, ou o PDF do Inter. Dá para escolher vários arquivos de uma vez, e importar o mesmo de novo não duplica nada.

## 4. Pôr no celular

Abra o site no navegador do celular e use **Adicionar à Tela de Início**. Ele abre em tela cheia, como um app.

## Ver no computador antes de publicar

Abrir o `index.html` com dois cliques não funciona, porque o navegador bloqueia módulos nesse caso. Use a extensão **Live Server** do VS Code, ou rode `python3 -m http.server` na pasta e abra `http://localhost:8000`.

## Onde mexer

| Arquivo | O que tem |
|---|---|
| `css/app.css` | Layout e ajustes visuais. Comece por aqui. |
| `css/arco.css` | Tokens e componentes oficiais do Arco Design |
| `js/config.js` | Nome do site e dados do Firebase |
| `js/app.js` | Telas e interações |
| `js/calculo.js` | Regras: fixa, recorrente, novidade, variação |
| `js/gastos.js` | Leitura do extrato e categorias. Suas regras pessoais ficam no banco, não aqui. |
| `js/pdf/` | Leitor de PDF (PDF.js, licença Apache 2.0), usado só ao importar fatura |
| `js/banco.js` | Login e gravação |
| `js/demo.js` | Dados fictícios do modo demonstração |

Para trocar a cor principal, redefina `--primary-1` a `--primary-10` no `body` de `app.css` (por exemplo, `--primary-6: var(--purple-6);`).

Arco Design usa a licença MIT e Nunito Sans, a SIL OFL. Os textos estão em `licencas/`.
