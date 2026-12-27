<figure class="arch">
 <img class="diagram" src="/figures/ration-context.svg" alt="Διάγραμμα της ροής από τους χρήστες και τα δεδομένα έως την επίλυση σιτηρεσίου" />
 <div class="explain">
  <h3>Τι γίνεται στην πράξη</h3>
  <p>Οι τροφές και οι απαιτήσεις γίνονται ένα μαθηματικό μοντέλο. Ο GLPK δοκιμάζει τους επιτρεπτούς συνδυασμούς και κρατά τη λύση που καλύπτει τους στόχους με το μικρότερο κόστος.</p>
  <p>Το μέγιστο αποτύπωμα είναι πραγματικός περιορισμός. Το μοντέλο ελέγχει ότι το σταθμισμένο άθροισμα των τιμών CO₂-eq δεν ξεπερνά το όριο.</p>
  <p class="note">Η επίλυση τρέχει στον browser. Ο server κρατά μόνο τα δεδομένα λογαριασμού.</p>
 </div>
</figure>
<style>
 .arch{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:20px;align-items:start;color:var(--muted);font:14px/1.45 var(--sans);text-align:left}.diagram{width:100%;height:auto;border:1px solid var(--line);border-radius:var(--radius);background:var(--surface)}.explain{display:grid;gap:10px;align-content:start}.explain h3{color:var(--ink);font-size:20px}.explain p{color:var(--muted)}.note{border-top:1px solid var(--line);padding-top:12px;font-size:13px}@media(max-width:760px){.arch{grid-template-columns:1fr}}
</style>
