// Zugang zum Firebase-Projekt der Gelben Säcke (Werte aus firebaseConfig: apiKey und databaseURL). Beides ist kein Geheimnis, es sagt der Karte nur, wohin sie sich wendet.
// Sind sie eingetragen, gilt die Anmeldepflicht: Ohne Konto erscheint nur der Anmeldebildschirm.
// verantwortlich: Verein und Kontakt für den Datenschutzhinweis in der Karte.
// feedback: Mailadresse für Feedback, das eilt.
// Wer was lesen und ändern darf, prüft die Datenbank mit den Regeln aus firebase/regeln.js. Leer: Die Karte läuft ganz ohne Konten, jedes Handy für sich (Probeseite, Tests).
window.DIENST = { schluessel: 'AIzaSyADbLwOSsYJjtrpXfSzx6T0ZFYa1yTF4fg', ablage: 'https://gelbe-saecke-default-rtdb.europe-west1.firebasedatabase.app', verantwortlich: 'FSV Tübingen e.V., Ansprechpartner Jürgen Siefer, 00.wachsam-personen@icloud.com', feedback: '00.wachsam-personen@icloud.com' };
