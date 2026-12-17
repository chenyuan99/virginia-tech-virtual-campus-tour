"""Leafless crowns. Use independent variation to preserve the campus layout."""

from math import atan2, cos, sin, pi
from random import Random


def limb(a, b, radius):
    # Taper the limb toward its tip. All branches grow upwards.
    rings = [
        [
            (x + r * cos(i * 2 * pi / 3), y + r * sin(i * 2 * pi / 3), z)
            for i in range(3)
        ]
        for (x, y, z), r in [(a, radius), (b, radius * 0.45)]
    ]
    lo, hi = rings
    for i in range(3):
        yield (lo[i - 1], lo[i], hi[i], hi[i - 1])


def shoots(a, b, radius, detailed=False):
    x, y, z = b
    angle = atan2(y - a[1], x - a[0])
    rng = Random(round(x * 1017 + y * 613 + z * 337))
    for side in (-1, 1):
        turn = angle + side * rng.uniform(0.38, 1.22)
        span = radius * rng.uniform(6, 10)
        tip = (
            x + cos(turn) * span,
            y + sin(turn) * span,
            z + radius * rng.uniform(5, 12),
        )
        yield from limb(b, tip, radius * 0.57)
        if detailed:
            for k in (-1, 1):
                t = turn + k * rng.uniform(0.44, 1.35)
                d = radius * rng.uniform(3, 6)
                end = (
                    tip[0] + d * cos(t),
                    tip[1] + d * sin(t),
                    tip[2] + radius * rng.uniform(2, 7),
                )
                yield from limb(tip, end, radius * 0.25)


def crown(x, y, h, w):
    # Trees in the gardens and southern district originally had only a trunk.
    for i in range(6):
        a = i * 2.4 + x
        base = (x, y, h * (0.5 + i * 0.065))
        tip = (x + w * 0.57 * cos(a), y + w * 0.57 * sin(a), h + w * (i * 0.16 - 0.28))
        yield from limb(base, tip, w * 0.042)
        yield from shoots(base, tip, w * 0.038)
