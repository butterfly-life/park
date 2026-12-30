import { bake } from './foley.js';

// builds the sounds beside the page (sound.js), so that the picture never stops for them
self.onmessage = ({ data: names }) => {
  for (const name of names) {
    const d = bake(name);
    self.postMessage({ name, d }, [d.buffer]);
  }
};
