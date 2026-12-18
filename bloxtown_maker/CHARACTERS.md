# Characters

The easiest way: **tell Claude who you want** ("make a gym coach with a beard and a red shirt"). It runs everything
below for you. This page is for when you're curious.

**35 characters come ready to use.** See them all in `assets/cast_lineup.jpg`, or list them:

```
python make_video.py cast
```

## Way 1: Design them (easiest, no account, works offline, no Roblox needed)

Every character is a short entry in **`tools/my_cast.py`**: who they are, their height and skin colour, a shirt
design, a pants design, and their hair (with a colour). The clothes are drawn fresh by `tools/clothes.py`, so you
can make anyone you like:

```python
"coach": dict(role="the gym coach", height=1.15, skin=BROWN,
              top=dict(style="polo", color="#dc2626", trim="#f8fafc", logo="text:COACH"),
              bottom=dict(style="joggers", color="#111827", stripe="#f8fafc", shoes="#f8fafc"),
              hair=[(15280099803, "#1c1917"), (86095903432829, "#1c1917")]),
```

Then build them: `python tools/my_cast.py coach` and see them: `python tools/cast_picture.py coach`.

| part | choices |
|---|---|
| `top` style | tee, longsleeve, hoodie, zip_hoodie, jacket, varsity, raglan, stripes, flannel, sweater, polo, crop, dress, suit, labcoat, uniform, apron, vest, overalls_top, robe |
| `top` extras | `color`, `trim`, `inner` (shirt under a jacket), `tie`, `logo` (star, bolt, heart, circle, leaf, stripe, `number:7`, `text:WORD`), `logo_color`, `sleeve` (short/long/none) |
| `bottom` style | jeans, joggers, shorts, skirt, slacks, cargo, plaid_skirt, overalls |
| `bottom` extras | `color`, `trim`, `shoes`, `sole`, `socks`, `cuff`, `belt` |
| `hair` | pieces from `assets/hair/` (each `<id>.png` is its texture), with a new colour or `None` to keep it |
| `height` | 0.85 elf, 1.0 kid, 1.1-1.25 grown-up |

## Way 2: Your own clothing picture

Any Roblox shirt or pants template image (a .png, 585x559 pixels; draw your own) can be used with the Roblox-based
builder below, or dropped in place of a character's `assets/clothes/<name>_shirt.png`.

## Way 3: Use any Roblox item (needs Roblox installed and a free Roblox API key)

`new_character.py` builds characters from real Roblox catalog items. It needs **Roblox installed** (free from
roblox.com/download: the body shapes come from it) and, for items that aren't bundled, a free Roblox **API key**.
An API key is Roblox's official, safe way: it is NOT your password, it can only do what you allow, and you can delete
it any time.

> **Never give anyone your password or your browser "cookie" (.ROBLOSECURITY).** Anyone who asks for those, or a
> tool that needs them, can steal your account. This project never asks for them.

**Make the key (about 3 minutes):**

1. Go to **https://create.roblox.com/dashboard/credentials** and sign in to Roblox.
2. Click **Create API Key**.
3. Give it a name.
4. Under **Access Permissions**, open **Select API System**, pick **legacy-asset**, click **Add API System**, then
   in **Select Operations** tick **manage**.
5. Under **Security**, in **Accepted IP Addresses**, add `0.0.0.0/0` (means "from any computer"; or your own IP
   if you know it).
6. Pick an expiration date if you like, then click **Save & Generate Key**.
7. Click **Copy Key to Clipboard**. (You only see it once.)
8. Open the file **`keys.env`** in this folder (with Notepad), paste it after `ROBLOX_API_KEY=` so the line looks
   like `ROBLOX_API_KEY=abc123...`, and save. **Don't paste it into a chat.**

It must be a key on **your own** account (keys made for a group don't work for this).

**Use it:** the catalog id is the number in an item's web address: roblox.com/catalog/**6456894334**/Cool-Shirt

```
python new_character.py sam --like toby --shirt 6456894334 --pants 6460587931 --hair 119537025570923
python new_character.py sam --copy-user SomeRobloxName      # copies what that account is wearing
python new_character.py sam --like toby --shirt my_shirt.png --pants my_pants.png
```

**If it says "refused the API key":** check step 4 (legacy-asset, manage) and step 5 (IP addresses), and that the
key hasn't expired. Delete the key at the same page any time to turn it off.

## Where characters live

- `tools/my_cast.py`: every character's design.
- `avatars_classic/<name>.json`: the recipe written for each character (skin, clothes pictures, hair).
- `assets/clothes/`: the drawn shirt and pants pictures.
- `assets/avatars_classic/<name>/`: the built character the renderer uses.
- `assets/hair/`: the hair, hat and beard pieces; `assets/body/`: the blocky body shape.
