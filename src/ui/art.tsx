import scenes from '../assets/scenes.webp'
import splits from '../assets/splits.webp'

const CARDS = ['ppl', 'bro', 'ul', 'full', 'arnold', 'custom'], SCENES = ['empty', 'start']
/** Pictures of the app's own iron figure, rendered by tools/render_art.py. */
export const SplitArt = ({ id }: { id: string }) => <span className="split-art" aria-hidden style={{ backgroundImage: `url(${splits})`, backgroundPosition: `${(Math.max(0, CARDS.indexOf(id)) / (CARDS.length - 1)) * 100}% 0` }} />
export const Scene = ({ id }: { id: 'empty' | 'start' }) => <span className="scene" aria-hidden style={{ backgroundImage: `url(${scenes})`, backgroundPosition: `0 ${(SCENES.indexOf(id) / (SCENES.length - 1)) * 100}%` }} />
