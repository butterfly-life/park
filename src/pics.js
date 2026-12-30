// The painted portraits of the butterflies, for cards, the map and the book: public/butterflies/<species>.webp, the same
// wings as those that fly in the park (02_專案資料/butterfly_art, drawn after reference photos).

const BASE = import.meta.env.BASE_URL;
export const picture = (species) => `${BASE}butterflies/${species}.webp`;
export const butterfly = (species) => `<img class="bfly" src="${picture(species)}" alt="" draggable="false" />`;
