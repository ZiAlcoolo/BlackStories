// À lier à un Google Sheet (Extensions > Apps Script). Lance setup() une fois, puis change ADMIN_TOKEN
// dans Paramètres du projet > Propriétés du script. Déploiement : Application Web, exécuter en tant que
// "moi", accès "tout le monde".
const SHEET = 'Cartes', P = PropertiesService.getScriptProperties();

function setup() {
  P.setProperty('ADMIN_TOKEN', 'CHANGE-MOI');
  P.setProperty('FOLDER_ID', DriveApp.createFolder('Black Stories').getId());
  sheet();
}

const sheet = () => {
  const ss = SpreadsheetApp.getActive();
  let s = ss.getSheetByName(SHEET);
  if (!s) { s = ss.insertSheet(SHEET); s.appendRow(['id', 'categorie', 'enigme', 'solution', 'fid', 'date']); }
  return s;
};
const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

function doGet(e) {
  const rows = sheet().getDataRange().getValues().slice(1).filter(r => r[0]);
  if (e.parameter.action === 'img') {
    const fid = e.parameter.fid;
    if (!rows.some(r => r[4] === fid)) return out({ error: 'Image inconnue' });
    return out({ data: 'data:image/png;base64,' + Utilities.base64Encode(DriveApp.getFileById(fid).getBlob().getBytes()) });
  }
  return out(rows.map(r => ({ id: r[0], cat: r[1], q: r[2], a: r[3], fid: r[4] })));
}

function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.token !== P.getProperty('ADMIN_TOKEN')) return out({ ok: false, error: 'Code admin invalide' });
    const s = sheet();
    if (b.action === 'add') {
      const id = Utilities.getUuid().slice(0, 8);
      const blob = Utilities.newBlob(Utilities.base64Decode(b.img.split(',')[1]), 'image/png', id + '.png');
      const f = DriveApp.getFolderById(P.getProperty('FOLDER_ID')).createFile(blob);
      s.appendRow([id, b.cat, b.q, b.a, f.getId(), new Date()]);
      return out({ ok: true, id });
    }
    if (b.action === 'delete') {
      const v = s.getDataRange().getValues();
      for (let i = v.length - 1; i > 0; i--) if (v[i][0] === b.id) {
        try { DriveApp.getFileById(v[i][4]).setTrashed(true); } catch (_) {}
        s.deleteRow(i + 1);
      }
      return out({ ok: true });
    }
    return out({ ok: false, error: 'Action inconnue' });
  } catch (err) { return out({ ok: false, error: String(err) }); }
}
