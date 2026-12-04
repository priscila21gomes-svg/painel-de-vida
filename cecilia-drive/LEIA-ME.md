# Fotos do Espelho Mágico no Google Drive

Cada foto tirada em `espelho.html` é enviada para uma pasta do Google Drive por meio de um
pequeno script do Google Apps Script (`Code.gs`), que roda na conta Google de quem o publicar.

1. No Google Drive, crie uma pasta (ex.: **Fotos 1 aninho Cecília**) e abra-a.
   Copie o código do link: `https://drive.google.com/drive/folders/ESTE_CODIGO`.
2. Acesse <https://script.google.com>, clique em **Novo projeto** e cole o conteúdo de `Code.gs`.
3. Troque `COLE_AQUI_O_ID_DA_PASTA` pelo código copiado e salve.
4. **Implantar → Nova implantação →** tipo **App da Web**.
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
   Autorize o acesso ao Drive quando o Google pedir.
5. Copie o endereço do App da Web (termina em `/exec`) e cole em
   `public/cecilia/assets/config.js`, no campo `driveUrl`.

As fotos também continuam salvas no aparelho do convidado. Se a internet cair, o site
tenta enviar de novo quando a conexão voltar ou na próxima vez que a página for aberta.

## Carrossel "Fotos da festa no palácio"
O script também lista as fotos da pasta (`?list=1`) para o carrossel da página do Espelho Mágico
e devolve cada foto (`?id=...`) para os convidados compartilharem ou salvarem. Para isso, as fotos
da pasta ficam visíveis para quem tiver o link. Depois de trocar o código do script, publique uma
**nova versão** em Implantar → Gerenciar implantações (o endereço `/exec` continua o mesmo).
