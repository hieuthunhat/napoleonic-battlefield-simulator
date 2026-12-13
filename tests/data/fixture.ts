export function minimal() {
  const kf = (t: string, x: number) => ({
    t,
    pos: [x, 100],
    facing: 90,
    formation: 'line',
    state: 'holding',
    men: 800,
    morale: 80,
    confidence: 'documented',
    sourceRefs: ['s1'],
  });
  return {
    meta: {
      id: 'test',
      name: 'Test',
      date: '1815-06-18',
      belligerents: [
        { id: 'fr', name: 'French', colour: '#2244aa' },
        { id: 'al', name: 'Allied', colour: '#aa2222' },
      ],
      start: '1815-06-18T11:00',
      end: '1815-06-18T20:00',
      segments: [{ start: '1815-06-18T11:00', end: '1815-06-18T20:00' }],
      extent: { widthM: 8000, heightM: 6000, utmZone: 31, originLatLon: [50.7, 4.4] },
      outcome: 'Allied victory',
      sources: [{ id: 's1', citation: 'Some book' }],
    },
    oob: [
      {
        id: 'army-fr',
        name: 'Army',
        nation: 'France',
        side: 'fr',
        arm: 'infantry',
        uniform: 'french-line',
        men: 800,
        sourceRefs: ['s1'],
        children: [
          {
            id: 'bde-1',
            name: '1st Brigade',
            nation: 'France',
            side: 'fr',
            arm: 'infantry',
            uniform: 'french-line',
            men: 800,
            sourceRefs: ['s1'],
          },
        ],
      },
    ],
    tracks: { 'bde-1': [kf('1815-06-18T11:00', 100), kf('1815-06-18T11:30', 200)] },
    events: [{ t: '1815-06-18T11:15', text: 'Advance', units: ['bde-1'], confidence: 'documented', sourceRefs: ['s1'] }],
  };
}
