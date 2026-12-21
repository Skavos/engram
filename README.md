# Recall

(Repo und URL heißen aus Kompatibilitätsgründen weiter `engram`.)

Persönliche Lern-App (Android-PWA) mit FSRS-Wiederholung, Klausur-Priorität und ruhiger Oberfläche.
Verbindliche Projektregeln: [`CLAUDE.md`](CLAUDE.md).

```bash
npm install
npm run dev      # http://localhost:5173/engram/
npm test         # Vitest (src/core/__tests__)
npm run build    # Typecheck + Produktions-Build nach dist/
```

Deploy: Push auf `main` → GitHub Actions (`.github/workflows/deploy.yml`) → GitHub Pages
unter https://skavos.github.io/engram/. In den Repo-Einstellungen muss unter
*Pages → Build and deployment → Source* „GitHub Actions“ gewählt sein.
