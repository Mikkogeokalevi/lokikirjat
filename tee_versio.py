# -*- coding: utf-8 -*-
"""Paivittaa versiohistoria.json uudella merkinnalla — ajetaan paivita_tilaussivu.bat:ista."""
import json, io, sys, datetime, os

TIEDOSTO = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'versiohistoria.json')

kuvaus = sys.argv[1].strip() if len(sys.argv) > 1 and sys.argv[1].strip() else 'Muutoksia'

try:
    with io.open(TIEDOSTO, encoding='utf-8') as f:
        versiot = json.load(f)
except Exception:
    versiot = []

# versionumero: kasvatetaan viimeisimmän minor-osaa (1.6 -> 1.7)
uusi = '1.0'
if versiot and 'versio' in versiot[0]:
    try:
        major, minor = versiot[0]['versio'].split('.')
        uusi = '%s.%d' % (major, int(minor) + 1)
    except Exception:
        pass

tanaan = datetime.date.today()
versiot.insert(0, {
    'versio': uusi,
    'pvm': '%d.%d.%d' % (tanaan.day, tanaan.month, tanaan.year),
    'kuvaus': kuvaus,
})

with io.open(TIEDOSTO, 'w', encoding='utf-8') as f:
    json.dump(versiot, f, ensure_ascii=False, indent=2)

print('Versio %s merkitty: %s' % (uusi, kuvaus))
