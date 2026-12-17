"""Pack leaf-on and leaf-off lighting into the red and green channels."""

import numpy as np
from PIL import Image


def save_shadows(full, bare, path):
    # A shared palette compresses better than a full RGB shadow atlas.
    def level(image):
        return ((np.asarray(image, dtype="uint16") + 8) // 17).astype("uint8")

    image = Image.fromarray(level(full) * 16 + level(bare))
    image.putpalette(
        [channel for i in range(256) for channel in (i // 16 * 17, i % 16 * 17, 0)]
    )
    image.save(path, optimize=True)
