# Black Stories — nouvelle base

## Ce que contient cette première livraison
- `index.html` : interface joueur, recto/verso, chrono, baromètre, statistiques locales, cache de groupes et interface d'administration.
- `Code.gs` : API Apps Script, codes d'accès gérés dans les Propriétés du script, stockage Sheets/Drive et OCR Google Cloud Vision.
- L'URL Apps Script est déjà intégrée dans `index.html`.

## Installation
1. Créer un nouveau projet Google Apps Script.
2. Coller `Code.gs`.
3. Exécuter `setupBlackStories()` une fois et autoriser les accès demandés.
4. Dans **Paramètres du projet > Propriétés du script**, définir :
   - `PUBLIC_CODE` : code donné aux joueurs.
   - `ADMIN_CODE` : secret administrateur à conserver privé.
   - `VISION_API_KEY` : clé API Google Cloud Vision (activer Cloud Vision API et la facturation si nécessaire).
   `SPREADSHEET_ID` et `DRIVE_FOLDER_ID` sont créées par `setupBlackStories()`.
5. Déployer comme application web : exécuter en tant que propriétaire, accès « Tout le monde ».
6. Remplacer le contenu de `index.html` dans le dépôt GitHub Pages et publier.

## Sécurité / limites à traiter avant ouverture publique
- Le code public est vérifié côté serveur et n'est pas inclus dans le JavaScript.
- Les opérations d'écriture nécessitent un jeton de rôle admin délivré côté serveur.
- Le mode admin de cette version est accessible par le fragment `#manage` : ne pas communiquer ce détail aux joueurs. La protection réelle reste le `ADMIN_CODE` côté serveur.
- Les statistiques sont uniquement stockées dans `localStorage` sur cet appareil.
- Le cache hors ligne de cette version stocke les données des groupes dans `localStorage`; une prochaine itération doit déplacer les blobs vers IndexedDB/Cache Storage et ajouter un service worker pour une vraie disponibilité hors-ligne complète.
- Les photos sont stockées dans Drive et relues en base64 via l'API. Pour de gros volumes, prévoir miniatures et pagination.
- La première version d'OCR extrait le texte complet de la photo. Le découpage automatique des illustrations recto/verso et la correction manuelle des zones d'image ne sont pas encore implémentés dans ce prototype.
- Les couvertures de groupes et la gestion de groupes dédiés (renommage/suppression) sont à compléter.
- Le jeton de session est conservé en session navigateur et expire au bout de 6 heures.
