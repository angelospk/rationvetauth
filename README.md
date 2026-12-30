# Ration Optimizer (Βελτιστοποίηση Σιτηρεσίων)

<a href="https://deepwiki.com/angelospk/rationvetauth"><img src="https://deepwiki.com/badge.svg" alt="Ask DeepWiki"></a>

Διαδικτυακή εφαρμογή υπολογισμού και βελτιστοποίησης σιτηρεσίων παραγωγικών ζώων, που αναπτύχθηκε στο πλαίσιο διπλωματικής εργασίας. Απευθύνεται σε φοιτητές Κτηνιατρικής/Γεωπονίας και επαγγελματίες που θέλουν να συνθέτουν ισορροπημένα σιτηρέσια με το ελάχιστο δυνατό κόστος.

Live demo: [rationvetauth.vercel.app](https://rationvetauth.vercel.app)

## Τι κάνει

- **Βελτιστοποίηση κόστους στον browser**: Χρησιμοποιεί Γραμμικό Προγραμματισμό (`GLPK.js`) client-side για να ελαχιστοποιήσει το ημερήσιο κόστος διατροφής, ικανοποιώντας τις θρεπτικές ανάγκες του ζώου και τα όρια κάθε ζωοτροφής.
- **Διαχείριση ζωοτροφών**: Προσθήκη και επεξεργασία προσαρμοσμένων ζωοτροφών με δικές σας θρεπτικές αναλύσεις και τιμές.
- **Αποθήκευση σιτηρεσίων**: Εγγραφή/σύνδεση μέσω PocketBase (email, Google, Facebook) για αποθήκευση, επεξεργασία και διαμοιρασμό σιτηρεσίων.
- **Εξαγωγή και μελέτη**: Υποστήριξη εξαγωγής σε Excel (`@e965/xlsx`) και scripts αξιολόγησης στον φάκελο `scripts/` και `docs/`.

## Αρχιτεκτονική

Η επίλυση του μοντέλου γραμμικού προγραμματισμού τρέχει τοπικά στον browser μέσω WebAssembly (`src/lib/glpk.js`). Το PocketBase χρησιμοποιείται για αυθεντικοποίηση χρηστών και αποθήκευση ζωοτροφών/σιτηρεσίων.

- **Frontend**: Svelte 5, SvelteKit, Tailwind CSS, Skeleton UI
- **Solver**: GLPK.js
- **Backend / Auth**: PocketBase

## Τοπική εκτέλεση

Απαιτείται Node.js 24+ (ή Bun).

```bash
git clone https://github.com/angelospk/rationvetauth.git
cd rationvetauth
npm install
npm run dev
```

Η εφαρμογή ανοίγει στο `http://localhost:5173`.

### Ρύθμιση PocketBase

Από προεπιλογή η εφαρμογή συνδέεται στο `https://rationvetauth.pockethost.io/` (βλ. `src/lib/pocketbase.svelte.ts`). Για δικό σας PocketBase instance, ορίστε στο `.env`:

```env
PUBLIC_POCKETBASE_URL=https://your-pocketbase-instance.example
```

## Scripts

```bash
npm run dev               # dev server
npm run build             # production build
npm run check             # svelte-check
npm run test:unit         # Vitest unit tests
npm run test:integration  # Playwright E2E tests
npm run study             # εκτέλεση study script (scripts/run-recoverable-study.ts)
```
