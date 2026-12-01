# Pinnwand – Audio-Prototyp (ByCS)

Klickbarer, statischer Prototyp der ByCS-Pinnwand mit neuer **Audio-Funktion** auf Karten. Reines HTML/CSS/JS, kein Build-Schritt.

**Live:** https://frauspeckner.github.io/Pinnwand_Audio/

## Ausprobieren
1. Karte anklicken → Seitenpanel öffnet sich rechts.
2. Im Bereich „Medien“ auf **Audio** klicken.
3. Wähle **Aufnehmen**, **Datei hochladen** oder **Link einfügen**.

Spalten und Karten lassen sich anlegen, umbenennen (Klick auf den Namen) und löschen. Der Zustand liegt im `localStorage`, Audio-Dateien in IndexedDB (nur auf diesem Gerät).

## UX-Entscheidungen
- **Vierter Button statt neuem Konzept:** „Audio“ steht gleichberechtigt neben Bild, Video, Link – gleiche goldene Optik, gleiche Position.
- **Eine Auswahl, drei klare Wege:** Ein Dialog mit großen Karten (Icon, Titel, Ein-Satz-Erklärung). Jede Quelle hat einen Zurück-Pfeil; Esc geht eine Ebene zurück.
- **Aufnehmen:** große Zeitanzeige, Pegelanzeige (zeigt, dass das Mikrofon hört), Pause/Fortsetzen, Stopp. Danach Anhören, *Neu aufnehmen* oder *Übernehmen* – nichts wird ungefragt gespeichert. Maximal 5 Minuten.
- **Fehler mit Ausweg:** Verweigerte Berechtigung, fehlendes Mikrofon oder nicht unterstützter Browser erklären konkret, was zu tun ist, und bieten „Erneut versuchen“ bzw. „Datei hochladen“ an.
- **Hochladen:** Drag & Drop oder Dateiauswahl; Prüfung auf MP3/M4A/WAV/OGG, max. 25 MB, lesbare Fehlermeldung am Feld.
- **Link:** Validierung der URL und Prüfung, ob wirklich Audio abspielbar ist.
- **Im Panel:** Player (Play/Pause, Fortschritt, Zeit, Tempo 0,75–1,5×), editierbare Beschriftung, *Ersetzen*, *Entfernen* mit **Rückgängig**-Hinweis statt Bestätigungsdialog, sowie **Alternativtext/Transkript** für Barrierefreiheit.
- **Auf der Karte:** kleines Badge mit Lautsprecher-Icon und Dauer; für Screenreader „Enthält Audio, Dauer …“.
- **Barrierefreiheit:** vollständig per Tastatur bedienbar, Fokus-Falle im Dialog, Fokus kehrt zum auslösenden Button zurück, ARIA-Labels/Live-Regionen, sichtbare Fokusrahmen, kontrastreiche Farben, `prefers-reduced-motion`.
- **Responsiv:** Auf schmalen Bildschirmen wird das Panel zur Vollbild-Ansicht.

## Rollen, Beschreibung, Interaktion
- **Nutzer immer sichtbar:** oben rechts steht, wer angemeldet ist (Name + Rolle); im Kartenpanel steht oben, wer die Karte erstellt hat. Auf Karten im Board erscheint der Autor als Avatar mit Namen. Über den Avatar lässt sich in der Demo zwischen Lehrkraft und Schüler/innen wechseln.
- **Beschreibung mit „i“:** Der Auftrag bzw. Lesetext öffnet sich in einem Modal und bleibt beim Aufnehmen sichtbar (lange Texte scrollen im Kasten). Lehrkräfte schreiben ihn dort; Schüler/innen lesen ihn in großer Schrift.
- **Abgabe (Grundschule):** Lehrkräfte aktivieren pro Karte „Abgabe“. Beim Öffnen der Karte erscheint der Aufnahme-Dialog direkt; Schüler/innen können ihre Abgabe wieder anhören und mit dem ✕ löschen. Ablauf: sprechen mit „Los geht’s!“ → „Fertig“ → Anhören → „Abgeben“. Auf der Karte zeigt „Abgabe 2/3“ den Stand.
- **Schüler/innen:** nur Leserecht, dazu Likes und Kommentare (eigene Kommentare löschbar).
- **Zentrale Einstellungen** (Zahnrad, nur Lehrkraft): Leserechte, Kommentare und Likes für die ganze Pinnwand ein-/ausschalten. Ohne Leserecht sehen Schüler/innen einen Hinweis „noch nicht freigegeben“.

## Hinweise
- Mikrofonzugriff funktioniert nur über HTTPS bzw. `localhost` (GitHub Pages ist HTTPS).
- Link-Audio spielt nur, wenn der fremde Server das Einbetten erlaubt.
- Bild, Video und Link sind im Prototyp nur Attrappen.

## Dateien
`index.html` · `css/styles.css` · `js/store.js` (Zustand) · `js/audio.js` (Dialog, Recorder, Player) · `js/app.js` (Board, Panel)

## Abgabe einsammeln

Lehrkräfte aktivieren pro Karte „Abgabe einsammeln“ und wählen mit Klick-Chips die erlaubten Arten (Audio, Video, Bild, Datei), wer die Abgaben sieht (nur die eigene oder alle) und ob sich Schüler/innen gegenseitig bewerten dürfen (Herz + Kurzkommentar, nur bei „Alle“). Schüler/innen sehen große Knöpfe (Sprechen, Video, Foto, Datei), geben mit einem Klick ab und können ihre Abgabe löschen oder ersetzen. Die Lehrkraft gibt unter jeder Abgabe direkt Rückmeldung (Schnellauswahl „⭐ Super!“ usw.), die nur die jeweilige Schülerin bzw. der jeweilige Schüler sieht.
