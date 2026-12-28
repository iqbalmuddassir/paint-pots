"""Download the OpenMoji 17.0.0 pictures."""
import os, urllib.request

os.chdir(os.path.dirname(os.path.abspath(__file__)))

MEET = {
    'apple': '1F34E', 'strawberry': '1F353', 'ladybug': '1F41E', 'fire-engine': '1F692',
    'fish': '1F41F', 'whale': '1F433', 'jeans': '1F456', 'droplet': '1F4A7',
    'grapes': '1F347', 'umbrella': '2602', 'purple-heart': '1F49C', 'hyacinth': '1FABB',
    'banana': '1F34C', 'sun': '2600', 'chick': '1F424', 'lemon': '1F34B',
    'orange': '1F34A', 'carrot': '1F955', 'fox': '1F98A', 'basketball': '1F3C0',
    'frog': '1F438', 'leaf': '1F343', 'turtle': '1F422', 'broccoli': '1F966',
    'sheep': '1F411', 'swan': '1F9A2', 'snowman': '26C4', 'egg': '1F95A',
    'pig': '1F416', 'flamingo': '1F9A9', 'blossom': '1F338', 'shell': '1F41A',
    'black-heart': '1F5A4', 'penguin': '1F427', 'top-hat': '1F3A9', 'eight-ball': '1F3B1',
    'elephant': '1F418', 'koala': '1F428', 'rock': '1FAA8', 'mouse': '1F401',
    'bear': '1F43B', 'chestnut': '1F330', 'monkey': '1F412', 'cookie': '1F36A',
    'paintbrush': '1F58C', 'palette': '1F3A8', 'star': '2B50', 'rainbow': '1F308', 'globe': '1F30F',
}
PAGES = {
    'apple': '1F34E', 'whale': '1F433', 'grapes': '1F347', 'banana': '1F34C', 'orange': '1F34A', 'frog': '1F438',
    'sheep': '1F411', 'pig': '1F416', 'cat': '1F408-200D-2B1B', 'elephant': '1F418', 'bear': '1F43B', 'rainbow': '1F308',
}
OPENMOJI = 'https://cdn.jsdelivr.net/npm/openmoji@17.0.0/color/svg/{}.svg'


def get(url, path):
    try:
        data = urllib.request.urlopen(url, timeout=30).read()
    except Exception:
        return False
    for old, new in RECOLOR.get(path, []):
        data = data.replace(old.encode(), new.encode()).replace(old.upper().encode(), new.encode())
    open(path, 'wb').write(data)
    return True


# recolor so the picture reads as its color
RECOLOR = {'../media/meet/orange.svg': [('#f1b31c', '#f5891f'), ('#e27022', '#d9621a')]}
miss = [k for k, c in MEET.items() if not get(OPENMOJI.format(c), f'../media/meet/{k}.svg')]
miss += ['page ' + k for k, c in PAGES.items() if not get(OPENMOJI.format(c), f'../media/pages/{k}.svg')]
print(len(MEET), 'pictures,', len(PAGES), 'pages; missing:', ', '.join(miss) or 'none')
