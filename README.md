# Black Stories

Application web (PWA sur GitHub Pages) propulsée par Google Apps Script, Google Sheets et Google Drive.

## Contenu du projet
- `index.html` : interface joueur (recto/verso, chrono, baromètre, statistiques locales, mode hors-ligne IndexedDB) et interface d'administration (détourage manuel + OCR).
- `Code.gs` : API Google Apps Script (`doPost`), gestion des sessions, stockage Google Sheets / Google Drive et OCR Google Cloud Vision.
- `manifest.json`, `sw.js`, `icon.svg` : prise en charge PWA et mise en cache de l'application.

## Installation côté Google Apps Script
1. Ouvrir votre projet Google Apps Script et coller le contenu de `Code.gs` (supprimer `Bridge.html` s'il existait).
2. Exécuter `setupBlackStories()` une fois depuis l'éditeur et autoriser les accès demandés (crée automatiquement le Google Sheet et le dossier Google Drive).
3. Aller dans **Paramètres du projet (icône engrenage) > Propriétés du script** et vérifier/ajouter exactement ces clés :
   - `BS_PUBLIC_CODE` : mot de passe joueur.
   - `BS_ADMIN_CODE` : mot de passe administrateur.
   - `BS_VISION_API_KEY` : *(optionnel)* clé API Google Cloud Vision pour l'OCR.
   - *(Créés automatiquement par `setupBlackStories()`)* : `BS_SPREADSHEET_ID` et `BS_MEDIA_FOLDER_ID`.
4. Cliquer sur **Déployer > Nouveau déploiement** (ou **Gérer les déploiements > Modifier > Nouvelle version**) :
   - Type : **Application Web**
   - Exécuter en tant que : **Moi**
   - Qui peut accéder : **Tout le monde**
5. Copier l'URL `/exec` générée et vérifier qu'elle correspond à `const API_URL` dans `index.html`.

## Accès administrateur
- Raccourci clavier : `Ctrl + Maj + A`
- Ou sur mobile/tablette : ajouter `#manage` à la fin de l'URL de l'application.