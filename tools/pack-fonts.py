"""Build offline Chinese WOFF2 subsets with fonttools + brotli and local @fontsource packages."""

from io import BytesIO
from pathlib import Path
import re
import shutil

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / "entry/src/main/resources/rawfile/game"
ART = GAME / "art"
FONTS = ROOT / "node_modules/@fontsource"


def pack(label, package, weight, chars):
    # Fontsource also distributes the complete Simplified Chinese subset.
    # Using it retains the original metrics, including the vertical role labels.
    source = FONTS / package
    path = source / "files" / f"{package}-chinese-simplified-{weight}-normal.woff2"
    points = {ord(char) for char in chars}
    with TTFont(path, recalcTimestamp=False) as font:
        missing = points.difference(font.getBestCmap())
        if missing:
            raise ValueError(f"{package} missing " + "".join(map(chr, sorted(missing))))

        options = subset.Options()
        options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
        options.hinting = False
        cutter = subset.Subsetter(options=options)
        cutter.populate(unicodes=points)
        cutter.subset(font)

        # Give the modified fonts distinct internal names, retaining OFL notices.
        family = f"Yunhai {label.title()}"
        postscript = family.replace(" ", "") + "-Regular"
        for key, name in {1: family, 3: postscript, 4: family, 6: postscript}.items():
            font["name"].setName(name, key, 3, 1, 0x409)
        encoded = BytesIO()
        font.flavor = "woff2"
        font.save(encoded)

    encoded.seek(0)
    with TTFont(encoded) as result:
        cmap = result.getBestCmap()
        assert set(cmap) == points and result["OS/2"].usWeightClass == weight
        for code, glyph in cmap.items():
            assert result["glyf"][glyph].numberOfContours != 0, f"Blank glyph {chr(code)}"
    target = ART / f"{label}.woff2"
    target.write_bytes(encoded.getvalue())
    shutil.copyfile(source / "LICENSE", ART / f"{label}-LICENSE.txt")
    print(f"{target.name}  {len(chars)} glyphs  {target.stat().st_size:,} bytes")


if __name__ == "__main__":
    engine = (GAME / "engine.js").read_text(encoding="utf-8")
    heroes = re.findall(r"""\bhero\(\s*['"]([^'"]+)['"]""", engine)
    if len(heroes) != 10:
        raise ValueError("Expected the ten hero names from engine.js")
    brush = set("云海争鸣胜利落败对战结束逐星远征踏渡巡关天阙巅" + "".join(heroes))

    text = "".join(path.read_text(encoding="utf-8") for path in GAME.iterdir()
                   if path.suffix in {".html", ".js", ".css"})
    song = brush.union(re.findall(r"[\u3400-\u9fff\u3001-\u303f\uff01-\uff5e·]", text))
    ART.mkdir(exist_ok=True)
    pack("brush", "ma-shan-zheng", 400, brush)
    pack("song", "noto-serif-sc", 600, song)
