const CONFIG = {
  DB_ID: 'BS_SPREADSHEET_ID',
  FOLDER_ID: 'BS_MEDIA_FOLDER_ID',
  PUBLIC_CODE: 'BS_PUBLIC_CODE',
  ADMIN_CODE: 'BS_ADMIN_CODE',
};

/*
 * INITIALISATION (à exécuter une seule fois manuellement)
 */

function setupBlackStories() {
  const props = PropertiesService.getScriptProperties();

  let ss;
  const existingId = props.getProperty(CONFIG.DB_ID);

  if (existingId) {
    ss = SpreadsheetApp.openById(existingId);
  } else {
    ss = SpreadsheetApp.create('Black Stories - Base de données');
    props.setProperty(CONFIG.DB_ID, ss.getId());
  }

  createSheet_(ss, 'Groups', [
    'id', 'name', 'cover', 'createdAt'
  ]);

  createSheet_(ss, 'Cards', [
    'id', 'groupId', 'title', 'riddleText',
    'frontImage', 'solutionTitle', 'solutionText',
    'backImage', 'createdAt'
  ]);

  let folderId = props.getProperty(CONFIG.FOLDER_ID);

  if (!folderId) {
    const folder = DriveApp.createFolder('Black Stories - Images');
    props.setProperty(CONFIG.FOLDER_ID, folder.getId());
  }

  Logger.log('Base : ' + ss.getUrl());
}

function createSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  }
}

/*
 * POINTS D'ENTREE HTTP (WEB APP)
 */

function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({
      ok: true,
      message: 'Black Stories API opérationnelle.'
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  let response;

  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const result = api(body.action, body.payload);

    response = {
      success: true,
      result: result
    };
  } catch (error) {
    response = {
      success: false,
      error: error && error.message ? error.message : String(error)
    };
  }

  return ContentService
    .createTextOutput(JSON.stringify(response))
    .setMimeType(ContentService.MimeType.JSON);
}

/*
 * ROUTEUR API
 */

function api(action, payload) {
  payload = payload || {};

  switch (action) {
    case 'publicLogin':
      return publicLogin(payload.code);

    case 'adminLogin':
      return adminLogin(payload.code);

    case 'getData':
      return getData(payload.token);

    case 'saveGroup':
      return saveGroup(payload.token, payload.data);

    case 'deleteGroup':
      return deleteGroup(payload.token, payload.id);

    case 'saveCard':
      return saveCard(payload.token, payload.data);

    case 'deleteCard':
      return deleteCard(payload.token, payload.id);

    case 'recognizeText':
      return recognizeText(payload.token, payload.imageData);

    case 'getImageBase64':
      return getImageBase64(payload.token, payload.url);

    default:
      throw new Error('Action API inconnue : ' + action);
  }
}

/*
 * AUTHENTIFICATION PERMANENTE (JETON SIGNÉ HMAC-SHA256)
 */

function publicLogin(code) {
  return login_(code, 'public');
}

function adminLogin(code) {
  return login_(code, 'admin');
}

function getSigningSecret_(role, expectedCode) {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('BS_TOKEN_SECRET');

  if (!secret) {
    secret = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('BS_TOKEN_SECRET', secret);
  }

  // Lié au code actuel : si vous modifiez BS_PUBLIC_CODE ou BS_ADMIN_CODE,
  // tous les anciens appareils sont automatiquement déconnectés.
  return secret + '|' + role + '|' + String(expectedCode).trim();
}

function signToken_(payloadStr, secret) {
  const signatureBytes = Utilities.computeHmacSha256Signature(payloadStr, secret);
  return Utilities.base64EncodeWebSafe(signatureBytes).replace(/=+$/, '');
}

function login_(code, role) {
  const property = role === 'admin'
    ? CONFIG.ADMIN_CODE
    : CONFIG.PUBLIC_CODE;

  const expected = PropertiesService
    .getScriptProperties()
    .getProperty(property);

  if (!expected) {
    throw new Error('Propriété ' + property + ' non configurée dans Apps Script.');
  }

  if (String(code || '').trim() !== String(expected).trim()) {
    throw new Error('Code incorrect.');
  }

  const nonce = Utilities.getUuid().replace(/-/g, '');
  const payloadStr = role + '.' + nonce;
  const sig = signToken_(payloadStr, getSigningSecret_(role, expected));

  return {
    token: payloadStr + '.' + sig,
    role: role
  };
}

function checkAccess_(token, adminRequired) {
  if (!token || typeof token !== 'string') {
    throw new Error('Session invalide. Reconnecte-toi.');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Session expirée. Reconnecte-toi.');
  }

  const role = parts[0];
  const nonce = parts[1];
  const providedSig = parts[2];

  if (role !== 'admin' && role !== 'public') {
    throw new Error('Rôle invalide.');
  }

  const property = role === 'admin'
    ? CONFIG.ADMIN_CODE
    : CONFIG.PUBLIC_CODE;

  const expected = PropertiesService
    .getScriptProperties()
    .getProperty(property);

  if (!expected) {
    throw new Error('Accès révoqué. Reconnecte-toi.');
  }

  const expectedSig = signToken_(
    role + '.' + nonce,
    getSigningSecret_(role, expected)
  );

  if (providedSig !== expectedSig) {
    throw new Error('Code modifié ou session révoquée. Reconnecte-toi.');
  }

  if (adminRequired && role !== 'admin') {
    throw new Error('Accès administrateur requis.');
  }

  return role;
}

/*
 * BASE DE DONNEES
 */

function database_() {
  const id = PropertiesService.getScriptProperties()
    .getProperty(CONFIG.DB_ID);

  if (!id) {
    throw new Error('Exécute setupBlackStories() en premier dans Apps Script.');
  }

  return SpreadsheetApp.openById(id);
}

function readTable_(sheet) {
  if (!sheet) return [];

  const values = sheet.getDataRange().getValues();

  if (values.length < 2) return [];

  const headers = values[0];

  return values.slice(1)
    .filter(row => row[0] !== '')
    .map(row => {
      const obj = {};
      headers.forEach((header, i) => {
        const cell = row[i];
        obj[header] = cell instanceof Date ? cell.toISOString() : cell;
      });
      return obj;
    });
}

function findRow_(sheet, id) {
  const values = sheet.getDataRange().getValues();

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(id)) {
      return i + 1;
    }
  }

  return -1;
}

function getData(token) {
  checkAccess_(token, false);

  const ss = database_();

  return {
    groups: readTable_(ss.getSheetByName('Groups')),
    cards: readTable_(ss.getSheetByName('Cards'))
  };
}

/*
 * GROUPES
 */

function saveGroup(token, data) {
  checkAccess_(token, true);
  data = data || {};

  const name = String(data.name || '').trim();
  if (!name) throw new Error('Nom obligatoire.');

  const sheet = database_().getSheetByName('Groups');
  const id = data.id || Utilities.getUuid();
  const row = findRow_(sheet, id);

  let old = [];
  if (row > 0) {
    old = sheet.getRange(row, 1, 1, 4).getValues()[0];
  }

  const cover = data.cover
    ? saveImage_(data.cover)
    : (old[2] || '');

  const values = [id, name, cover, old[3] || new Date()];

  if (row > 0) {
    sheet.getRange(row, 1, 1, 4).setValues([values]);
  } else {
    sheet.appendRow(values);
  }

  return { id: id };
}

function deleteGroup(token, id) {
  checkAccess_(token, true);

  const ss = database_();
  const cards = readTable_(ss.getSheetByName('Cards'));

  if (cards.some(c => String(c.groupId) === String(id))) {
    throw new Error('Supprime d’abord les cartes du groupe.');
  }

  const sheet = ss.getSheetByName('Groups');
  const row = findRow_(sheet, id);

  if (row > 0) sheet.deleteRow(row);

  return true;
}

/*
 * CARTES
 */

function saveCard(token, data) {
  checkAccess_(token, true);
  data = data || {};

  const ss = database_();

  const exists = readTable_(ss.getSheetByName('Groups'))
    .some(g => String(g.id) === String(data.groupId));

  if (!exists) throw new Error('Groupe invalide.');

  if (!data.title || !data.riddleText || !data.solutionText) {
    throw new Error('Titre, énigme et solution obligatoires.');
  }

  const sheet = ss.getSheetByName('Cards');
  const id = data.id || Utilities.getUuid();
  const row = findRow_(sheet, id);

  let old = [];

  if (row > 0) {
    old = sheet.getRange(row, 1, 1, 9).getValues()[0];
  }

  const frontImage = data.frontImage
    ? saveImage_(data.frontImage)
    : (old[4] || '');

  const backImage = data.backImage
    ? saveImage_(data.backImage)
    : (old[7] || '');

  const values = [
    id,
    data.groupId,
    data.title,
    data.riddleText,
    frontImage,
    data.solutionTitle || '',
    data.solutionText,
    backImage,
    old[8] || new Date()
  ];

  if (row > 0) {
    sheet.getRange(row, 1, 1, 9).setValues([values]);
  } else {
    sheet.appendRow(values);
  }

  return { id: id };
}

function deleteCard(token, id) {
  checkAccess_(token, true);

  const sheet = database_().getSheetByName('Cards');
  const row = findRow_(sheet, id);

  if (row > 0) sheet.deleteRow(row);

  return true;
}

/*
 * IMAGES DRIVE
 */

function saveImage_(data) {
  if (/^https:\/\/drive\.google\.com\/thumbnail\?id=/.test(String(data))) {
    return data;
  }

  const match = String(data).match(
    /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/
  );

  if (!match) throw new Error('Image non valide.');

  const blob = Utilities.newBlob(
    Utilities.base64Decode(match[2]),
    match[1],
    Utilities.getUuid() + '.png'
  );

  const folderId = PropertiesService.getScriptProperties()
    .getProperty(CONFIG.FOLDER_ID);

  if (!folderId) {
    throw new Error('Dossier Drive non configuré. Exécute setupBlackStories().');
  }

  const file = DriveApp.getFolderById(folderId).createFile(blob);

  file.setSharing(
    DriveApp.Access.ANYONE_WITH_LINK,
    DriveApp.Permission.VIEW
  );

  return 'https://drive.google.com/thumbnail?id=' +
    file.getId() + '&sz=w1200';
}

function getImageBase64(token, url) {
  checkAccess_(token, false);

  const match = String(url || '').match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (!match) throw new Error('URL Drive non reconnue.');

  const file = DriveApp.getFileById(match[1]);
  const blob = file.getBlob();
  const mime = blob.getContentType() || 'image/png';

  return {
    dataUrl: 'data:' + mime + ';base64,' + Utilities.base64Encode(blob.getBytes())
  };
}

/*
 * OCR GRATUIT VIA GOOGLE DRIVE NATIF
 */

function recognizeText(token, imageData) {
  checkAccess_(token, true);

  if (typeof Drive === 'undefined') {
    throw new Error('Active le service « Drive API » dans Apps Script (menu Services + à gauche).');
  }

  const match = String(imageData).match(
    /^data:(image\/(?:jpeg|png));base64,(.+)$/
  );

  if (!match) {
    throw new Error('Format image non supporté pour l’OCR (JPEG ou PNG attendu).');
  }

  const ext = match[1] === 'image/png' ? '.png' : '.jpg';

  const blob = Utilities.newBlob(
    Utilities.base64Decode(match[2]),
    match[1],
    'bs_ocr_temp' + ext
  );

  let tempFileId = null;

  try {
    if (Drive.Files.create) {
      // Drive API v3 : la conversion en Google Doc déclenche l'OCR multilingue automatique
      const tempDoc = Drive.Files.create(
        {
          name: 'bs_ocr_temp_' + Utilities.getUuid(),
          mimeType: 'application/vnd.google-apps.document'
        },
        blob
      );
      tempFileId = tempDoc.id;
    } else {
      // Drive API v2 (fallback)
      const tempDoc = Drive.Files.insert(
        {
          title: 'bs_ocr_temp_' + Utilities.getUuid(),
          mimeType: 'application/vnd.google-apps.document'
        },
        blob,
        { ocr: true, ocrLanguage: 'fr' }
      );
      tempFileId = tempDoc.id;
    }

    const doc = DocumentApp.openById(tempFileId);
    const text = doc.getBody().getText().trim();

    return { text: text };

  } finally {
    if (tempFileId) {
      try {
        if (Drive.Files.delete) {
          Drive.Files.delete(tempFileId);
        } else if (Drive.Files.remove) {
          Drive.Files.remove(tempFileId);
        } else {
          DriveApp.getFileById(tempFileId).setTrashed(true);
        }
      } catch (e) {
        try { DriveApp.getFileById(tempFileId).setTrashed(true); } catch (_) {}
      }
    }
  }
}