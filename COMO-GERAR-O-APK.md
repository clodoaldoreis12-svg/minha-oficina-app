# Como gerar o APK do Romão's Car

Esta pasta é o projeto Android do app. O app inteiro vai dentro do APK (pasta `app/src/main/assets/www`), então ele abre mesmo sem internet.

Escolha **um** dos dois caminhos.

---

## Caminho A: pelo GitHub, sem instalar nada (≈ 10 min)

1. Crie uma conta grátis em https://github.com (se ainda não tiver).
2. Clique em **New repository** → nome `romaoscar-android` → **Private** → **Create repository**.
3. Na página do repositório vazio, clique em **uploading an existing file**.
4. Arraste **todo o conteúdo desta pasta** (incluindo a pasta `.github`, `app`, `gradle`, `gradlew` etc.) → **Commit changes**.
   - A pasta `.github` começa com ponto e pode ficar oculta. No Windows, ative “Itens ocultos” no Explorador; no Mac, aperte Cmd+Shift+. no Finder.
5. Abra a aba **Actions**. O processo “Gerar APK” começa sozinho (se pedir, clique em **I understand… enable**). Espere ficar com o ✓ verde (5 a 8 minutos).
6. Clique no processo concluído → no fim da página, em **Artifacts**, baixe **RomaosCar-APK** (vem em .zip; dentro está o `app-debug.apk`).

## Caminho B: pelo Android Studio no computador

1. Instale o Android Studio: https://developer.android.com/studio
2. **File → Open** → escolha esta pasta `romaoscar-android`. Espere ele baixar o que precisa (a primeira vez demora).
3. Menu **Build → Build App Bundle(s) / APK(s) → Build APK(s)**.
4. Quando terminar, clique em **locate**: o arquivo é `app/build/outputs/apk/debug/app-debug.apk`.

---

## Instalar no celular

1. Mande o `app-debug.apk` para o celular (WhatsApp para você mesmo, Google Drive, cabo USB…).
2. Toque no arquivo. O Android vai pedir para **permitir instalar apps desta fonte** (do WhatsApp, do Drive ou do Gerenciador de arquivos). Permita e toque em **Instalar**.
3. Se aparecer o aviso do Play Protect (“app desconhecido”), toque em **Mais detalhes → Instalar mesmo assim**. Isso aparece porque o app não veio da Play Store, não porque tem algo errado.

## Ligar a nuvem (sincronizar celular, notebook e equipe)

Sem o Firebase, cada celular guarda os próprios dados, separados. Para todos verem os mesmos dados:
1. Faça os passos 1 a 4 do `LEIA-ME.md` do app web (criar o projeto Firebase, login por e-mail, banco e regras).
2. Cole a configuração em `app/src/main/assets/www/firebase-config.js`.
3. Gere o APK de novo (caminho A: suba o arquivo alterado no GitHub e ele recompila sozinho).
4. Instale o APK novo por cima do antigo.

## Atualizar o app depois
- Mude os arquivos dentro de `app/src/main/assets/www/`.
- Em `app/build.gradle`, aumente `versionCode` (1 → 2 → 3…) para o celular aceitar instalar por cima.
- Gere e instale o APK novo.

## Para publicar na Play Store (opcional)
A loja exige um arquivo **.aab assinado** com uma chave sua: no Android Studio, **Build → Generate Signed App Bundle / APK**, e uma conta de desenvolvedor Google (taxa única de US$ 25). Guarde a chave: sem ela não dá para atualizar o app na loja.
