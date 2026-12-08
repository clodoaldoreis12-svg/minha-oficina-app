/* ------------------------------------------------------------------
   CONFIGURAÇÃO DO FIREBASE (nuvem, login por e-mail e senha)

   Enquanto este valor for null, o aplicativo funciona só neste aparelho
   (começa vazio; no primeiro acesso você cria o administrador).

   Para ligar a nuvem, siga o LEIA-ME.md e cole aqui o objeto que o
   Firebase mostra em  Configurações do projeto > Seus apps > Config, ex.:

   window.FIREBASE_CONFIG = {
     apiKey: "AIza...",
     authDomain: "romaoscar.firebaseapp.com",
     projectId: "romaoscar",
     storageBucket: "romaoscar.appspot.com",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abc123"
   };
------------------------------------------------------------------- */
window.FIREBASE_CONFIG = null;
