/**
 * Espelho Mágico (1 aninho da Cecília) + Google Drive.
 *  - POST: recebe uma foto e guarda na pasta.
 *  - GET ?list=1: lista as fotos da pasta (para o carrossel "Fotos da festa no palácio").
 *  - GET ?id=...: devolve uma foto da pasta (para compartilhar/salvar no celular).
 *  - POST action=delete: apaga (manda para a lixeira) uma foto, só com a chave secreta de quem a tirou.
 * Publicar em: Implantar > Nova implantação > App da Web
 *   Executar como: Eu  ·  Quem pode acessar: Qualquer pessoa
 * Ao alterar este código: Implantar > Gerenciar implantações > editar (lápis) > Versão: Nova versão > Implantar.
 */
const FOLDER_ID = "COLE_AQUI_O_ID_DA_PASTA";   // o código que aparece no link da pasta do Drive
const KEY = "cecilia-1-aninho";                  // o mesmo valor de driveKey em assets/config.js

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.key !== KEY) return out("negado");
    if (d.action === "delete") {
      const f = DriveApp.getFileById(String(d.id));
      if (!inFolder(f) || !d.token || f.getDescription() !== "h:" + hash(d.token)) return out("negado");
      f.setTrashed(true);
      return out("ok");
    }
    if (!d.data) return out("negado");
    const base64 = String(d.data).split(",").pop();
    const bytes = Utilities.base64Decode(base64);
    if (bytes.length > 15 * 1024 * 1024) return out("grande demais");
    const name = String(d.name || "foto.jpg").replace(/[^\w.\-]/g, "_");
    const file = DriveApp.getFolderById(FOLDER_ID).createFile(Utilities.newBlob(bytes, "image/jpeg", name));
    if (d.token) file.setDescription("h:" + hash(d.token));
    share(file);
    return out("ok:" + file.getId());
  } catch (err) {
    return out("erro: " + err);
  }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.list) {
      const it = DriveApp.getFolderById(FOLDER_ID).getFiles(), list = [];
      while (it.hasNext()) {
        const f = it.next();
        if (f.isTrashed() || !/^image\//.test(f.getMimeType())) continue;
        share(f);
        list.push({ id: f.getId(), name: f.getName(), t: f.getDateCreated().getTime() });
      }
      list.sort(function (a, b) { return b.t - a.t; });
      return ContentService.createTextOutput(JSON.stringify(list.slice(0, 300))).setMimeType(ContentService.MimeType.JSON);
    }
    if (p.id) {
      const f = DriveApp.getFileById(p.id);
      if (!inFolder(f) || f.isTrashed()) return out("negado");
      return out("data:" + f.getMimeType() + ";base64," + Utilities.base64Encode(f.getBlob().getBytes()));
    }
  } catch (err) {
    return out("erro: " + err);
  }
  return out("Espelho Mágico da Cecília: online");
}

// as fotos ficam visíveis para quem tem o link, para aparecerem no carrossel do site
function share(f) {
  try {
    if (f.getSharingAccess() !== DriveApp.Access.ANYONE_WITH_LINK) f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (err) {}
}

function inFolder(f) {
  const ps = f.getParents();
  while (ps.hasNext()) if (ps.next().getId() === FOLDER_ID) return true;
  return false;
}

// guarda só o "resumo" da chave, nunca a chave em si
function hash(t) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t))
    .map(function (b) { return ((b + 256) % 256).toString(16).padStart(2, "0"); }).join("");
}

function out(t) { return ContentService.createTextOutput(t); }
