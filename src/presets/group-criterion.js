export const GROUP_TEAMWORK_CRITERION = {
  id: 'gruppe-teamarbeit',
  category: 'Gemeinsame Gruppenleistung',
  label: 'Teamarbeit, Übergaben & Rollenverteilung in der Gruppe',
  description: 'Ausgewogene Redeanteile, flüssige Überleitungen zwischen den Beiträgen und sichtbare gegenseitige Unterstützung im Team.',
  weight: 2,
  isCoreContent: false,
  sharedInGroup: true,
  feedback: {
    du: {
      '3': 'Eure Rollenverteilung war ausgeglichen, die Übergaben griffen nahtlos ineinander und ihr habt euch gegenseitig aufmerksam unterstützt.',
      '2': 'Die Arbeit war sinnvoll im Team aufgeteilt und die Übergänge zwischen euren Beiträgen verliefen flüssig.',
      '1': 'Stimmt eure Übergaben vorab noch genauer aufeinander ab, damit das Thema wie aus einem Guss wirkt und alle ähnlich viel Redezeit haben.',
      '0': 'Plant vor dem Vortrag klar, wer welchen Teil übernimmt, wie ihr aneinander übergebt und wie ihr euch bei Rückfragen gegenseitig unterstützt.'
    },
    sie: {
      '3': 'Ihre Rollenverteilung war ausgeglichen, die Übergaben griffen nahtlos ineinander und Sie haben einander aufmerksam unterstützt.',
      '2': 'Die Beiträge waren sinnvoll im Team aufgeteilt und die Übergänge zwischen den Teilen verliefen flüssig.',
      '1': 'Stimmen Sie die Übergaben vorab noch enger aufeinander ab, damit ein stimmiges Gesamtbild und ausgewogene Redeanteile entstehen.',
      '0': 'Legen Sie im Team verbindlich fest, wer welchen Abschnitt verantwortet und wie die Übergaben im Vortrag gestaltet werden.'
    }
  }
};
