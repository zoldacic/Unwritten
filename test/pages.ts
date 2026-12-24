/** A section as Claude would send it, with any field changed. */
export function page(over: Record<string, any> = {}): string {
  const base = {
    title: 'The Ferry Stairs', prose: 'The river has gone out and not come back.\n\nOn the wet stairs a woman is counting boats.', summary: 'You reached the ferry stairs.', gm_notes: 'The ferrywoman sold the river.', adventure: 'The Drowned Bell', chapter: '',
    place: { id: 'ferry-stairs', name: 'Ferry Stairs', kind: 'water', area: 'Lower Harrow', from: '', direction: 'east', about: 'Stairs to a missing river.' },
    discovered: [{ id: 'bell-tower', name: 'Bell Tower', kind: 'ruin', area: 'Lower Harrow', from: 'ferry-stairs', direction: 'north', about: 'It rings under water.' }],
    quests: [], people: [{ name: 'Oda Brack', attitude: 'neutral', note: 'Counts the boats.' }], changes: {}, hazard: { name: '', damage: '', damage_type: '', save: 'none', dc: 0, half_on_save: false, poisons: false },
    encounter: { name: '', foes: [], distance: 'near', surprise: 'none', can_flee: true, cover: false }, rest: 'none', choices: [{ text: 'Ask her where the river went.', check: 'persuasion', dc: 12, needs: '' }, { text: 'Walk out onto the riverbed.', check: 'none', dc: 0, needs: '' }], ending: 'none',
  };
  return JSON.stringify({ ...base, ...over, changes: { gold: 0, gained: [], lost: [], heal: '', xp: 'none', inspiration: false, cures_poison: false, ...over.changes } });
}
