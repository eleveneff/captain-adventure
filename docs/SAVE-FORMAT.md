# Save format

Captain Adventure reads and writes the same envelope as Princess Explorer. The live save stays in `localStorage` under `captain-adventure-save-v1`. Export wraps that object. Import never writes unless the file passes the checks below.

## Envelope

```json
{
  "format": "princess-explorer-save",
  "formatVersion": 1,
  "game": "captain-adventure",
  "exportedAt": "2026-12-01T12:00:00.000Z",
  "save": {}
}
```

`format` must be `princess-explorer-save`. `formatVersion` is a number, at least 1. A higher version still imports when `save` itself is valid, and unknown fields on the envelope and inside `save` are kept.

A raw save object, the value stored under `captain-adventure-save-v1` with no envelope, is also accepted. It must still pass the save checks.

## Save object

`save` is a plain object. These fields are the ones a backup must keep:

| Field | Meaning |
| --- | --- |
| `score` | Coins. A finite number from 0 through 1000000000. Required. |
| `shop.owned` | Bought items and outfits. Keys are item ids, values are true. |
| `shop.equip` | Worn outfit slots, such as `outfit`, `hat`, `hair`, `shoes`, `acc`. |
| `badges` | Stars and other badges already earned. |
| `prizes` | Vehicles already earned, such as the yacht. |
| `sound` | Sound on or off. |
| `bigText` | Bigger text switch. |
| `reduceMotion` | Reduce motion switch. |
| `howPlayed` | 1 after the first-run how-to has been stored. |
| `v45` | Lair parts already built. |

Other keys (`pos`, `fuel`, `mg`, `streak`) travel with the file. Leave them in place.

The import confirm screen shows Captain's own name for the item, such as Captain's Hat or Huge Yacht, not the stored id.

## Rejected files

A rejected file does not change the current save. Reject when:

- the text is not JSON
- the envelope name is wrong, or `formatVersion` is missing or below 1
- `save` is missing, an array, or not an object
- `score` is missing, not a number, negative, or above 1000000000
- `shop` is present and is not an object

The write itself is checked. If the stored text cannot be read back, the previous `captain-adventure-save-v1` string is put back.
