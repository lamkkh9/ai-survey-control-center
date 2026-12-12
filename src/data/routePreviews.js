export function getRoutePreviews(store) {
  return {
    platforms: {
      columns: ['Nền tảng', 'Môi trường', 'Khảo sát'],
      rows: store.platforms.map(({ id, name, environment }) => [
        name, environment, store.surveys.filter(({ platformId }) => platformId === id).length,
      ]),
    },
  };
}
