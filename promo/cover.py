"""Make the widescreen poster from the film's closing scene."""
from film import BLUE, INK, ROOT, WHITE, bg, card, cards, label, sk, surf

bg(WHITE, 0xffdce2ff)
card('icon.png', 335, 203, 145, 0, 32, False)
label('Screenshot Studio', 450, 255, 146, INK, 'Bold', 0, -.04)
label('Store-ready artwork from real screenshots.', 960, 375, 66, BLUE, 'Semibold')
for i, name in enumerate(['QuietGuard.jpg', 'aurora/01-home.jpg', 'Keepout.jpg', cards[0], 'Wordkeep.jpg']):
    d = i - 2
    card(name, 960 + d * 403, 817 + d*d*24, 392, d*3.5)
(ROOT / 'cover.jpg').write_bytes(bytes(surf.makeImageSnapshot().encodeToData(sk.kJPEG, 96)))
