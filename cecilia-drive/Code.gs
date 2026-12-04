/**
 * Recebe as fotos do Espelho Mágico (1 aninho da Cecília) e guarda numa pasta do Google Drive.
 * Publicar em: Implantar > Nova implantação > App da Web
 *   Executar como: Eu  ·  Quem pode acessar: Qualquer pessoa
 */
const FOLDER_ID = "COLE_AQUI_O_ID_DA_PASTA";   // o código que aparece no link da pasta do Drive
const KEY = "cecilia-1-aninho";                  // o mesmo valor de driveKey em assets/config.js

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.key !== KEY || !d.data) return out("negado");
    const base64 = String(d.data).split(",").pop();
    const bytes = Utilities.base64Decode(base64);
    if (bytes.length > 15 * 1024 * 1024) return out("grande demais");
    const name = String(d.name || "foto.jpg").replace(/[^\w.\-]/g, "_");
    DriveApp.getFolderById(FOLDER_ID).createFile(Utilities.newBlob(bytes, "image/jpeg", name));
    return out("ok");
  } catch (err) {
    return out("erro: " + err);
  }
}

function doGet() { return out("Espelho Mágico da Cecília: online"); }

function out(t) { return ContentService.createTextOutput(t); }
