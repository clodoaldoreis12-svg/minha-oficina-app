# Romão's Car – Controle da oficina

Aplicativo web instalável (PWA): funciona no celular (Android e iPhone) como um app, com ícone na tela inicial, e no notebook pelo navegador. Os dados ficam na nuvem (Google Firebase) e são os mesmos em todos os aparelhos.

## O que tem

- **Login por e-mail e senha.** Dois perfis:
  - **Administrador**: lança OS para qualquer mecânico, vê tudo (todas as OS, despesas, lucro), cadastra usuários e muda as configurações.
  - **Mecânico**: só vê e lança as OS em que ele é o responsável, e a própria comissão. Não vê despesas, lucro nem os outros mecânicos. Isso é garantido **no servidor** (arquivo `firestore.rules`), não só escondido na tela.
- **Ordem de serviço (OS)** com número automático, entrada, previsão de entrega, situação (orçamento → aprovado → em serviço → aguardando peça → pronto → entregue), veículo, cliente, WhatsApp, relato, checklist de entrada (combustível, estepe, documento…), avarias, diagnóstico, vários serviços por OS, peças com quantidade, desconto, forma de pagamento e % do mecânico.
- **Dar baixa**: marca a OS como entregue com a data de saída e mostra **quantos dias o carro ficou na oficina**.
- **Histórico por placa**: ao digitar uma placa que já veio, mostra as visitas anteriores e preenche os dados.
- **Pátio**: lista dos carros na oficina agora, com os dias contando e alerta de atraso.
- **Relatórios e gráficos** (Dia, Semana, Mês, Ano ou período livre), com filtro por **categoria (tipo de serviço)**, mecânico e forma de pagamento: faturamento, OS entregues, serviços realizados, ticket médio, média por serviço, serviços e faturamento por dia/semana/mês, dias médios na oficina, maior permanência, tabelas por tipo, por mecânico e lista de OS (copiável para o Excel).
- **Imprimir / PDF** da OS com termo de garantia e assinatura; **enviar resumo pelo WhatsApp**.
- **Despesas** e **lucro** (só administrador), **cópia de segurança** (baixar e restaurar).
- Funciona **sem internet**: o que for lançado offline sobe quando a conexão volta.

## Antes de ligar a nuvem

Enquanto `firebase-config.js` estiver com `null`, o app já funciona, mas **só no aparelho em que foi aberto** (sem sincronizar entre celular e notebook). Ele começa vazio: no primeiro acesso você cria a conta do administrador e cadastra a equipe. Para usar em vários aparelhos, siga os passos abaixo.

## Colocar no ar (gratuito para uma oficina)

O plano gratuito do Firebase (Spark) atende com folga uma oficina pequena.

### 1. Criar o projeto
1. Entre em https://console.firebase.google.com com uma conta Google da oficina.
2. **Adicionar projeto** → nome `romaoscar` → pode desativar o Google Analytics → Criar.

### 2. Ligar o login por e-mail
1. Menu **Criação → Authentication → Vamos começar**.
2. Aba **Método de login** → **E-mail/senha** → Ativar → Salvar.
3. (Opcional) Aba **Modelos** → idioma **Português (Brasil)**, para o e-mail de “esqueci minha senha” chegar em português.

### 3. Criar o banco de dados
1. Menu **Criação → Firestore Database → Criar banco de dados**.
2. Local: `southamerica-east1 (São Paulo)` → **Iniciar no modo de produção**.
3. Aba **Regras**: apague o que estiver lá, cole todo o conteúdo do arquivo `firestore.rules` e clique em **Publicar**.

### 4. Pegar a configuração do app
1. Engrenagem ⚙ → **Configurações do projeto** → em “Seus apps”, clique no ícone **</>** (Web).
2. Apelido `romaoscar-web` → marque **Também configurar o Firebase Hosting** → Registrar.
3. Copie o objeto `firebaseConfig` que aparece e cole em `firebase-config.js`, trocando `null`:
   ```js
   window.FIREBASE_CONFIG = { apiKey: "...", authDomain: "...", projectId: "...", storageBucket: "...", messagingSenderId: "...", appId: "..." };
   ```
   (Essas chaves não são senhas; quem protege os dados são as regras do passo 3.)

### 5. Publicar (Firebase Hosting)
No computador, com o Node.js instalado (https://nodejs.org), abra o terminal na pasta do app:
```
npm install -g firebase-tools
firebase login
firebase use --add        (escolha o projeto romaoscar)
firebase deploy
```
Ao terminar, aparece o endereço do app, algo como `https://romaoscar.web.app`. Esse é o link para o celular e o notebook.

> Alternativa sem terminal: qualquer hospedagem de site estático com HTTPS serve (Netlify Drop, Vercel, GitHub Pages). Basta enviar a pasta inteira. Nesse caso, cole as regras do `firestore.rules` pelo console (passo 3).

### 6. Primeiro acesso
1. Abra o link → **Primeiro acesso: criar conta do administrador** → nome, e-mail e senha. Isso só funciona uma vez; depois fica bloqueado.
2. Vá em **Usuários** e cadastre cada mecânico com e-mail, senha inicial e % padrão. Passe o e-mail e a senha para ele.
3. Em **Configurações**, ajuste nome, telefone, endereço, tipos de serviço e checklist.

### 7. Instalar no celular
- **Android (Chrome)**: abra o link → menu ⋮ → **Instalar app** (ou “Adicionar à tela inicial”).
- **iPhone (Safari)**: abra o link → botão Compartilhar → **Adicionar à Tela de Início**.
- **Notebook (Chrome/Edge)**: ícone de instalar na barra de endereço, ou use pelo navegador mesmo.

## Arquivos
| Arquivo | Para que serve |
|---|---|
| `index.html` | telas e visual |
| `app.js` | toda a lógica (login, OS, relatórios) |
| `firebase-config.js` | chaves do seu projeto Firebase |
| `firestore.rules` | quem pode ver e gravar o quê (perfis) |
| `manifest.webmanifest`, `sw.js`, `icons/` | instalação como app e funcionamento offline |
| `firebase.json` | configuração da publicação |

## Dicas
- Bloquear um mecânico que saiu: **Usuários** → editar → desmarque “Acesso liberado”.
- Mecânico esqueceu a senha: na tela de login, “Esqueci minha senha”, ou o administrador clica em “Enviar e-mail para trocar a senha”.
- Faça um **backup** por mês em Configurações → Baixar backup.
- Os dados do esboço anterior (o app antigo no Claude) não passam sozinhos para cá; se tiver poucos lançamentos, relance; se tiver muitos, me peça um conversor.
