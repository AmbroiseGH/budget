"""Récupère le cours de l'ETF Amundi PEA S&P 500 (FR0011871128, PSP5 sur Euronext Paris)
et l'écrit dans cours.json. L'appli Budget lit ce fichier (branche « cours » du dépôt)."""
import json, re, sys, urllib.request
from datetime import datetime, timezone

ISIN = "FR0011871128"
SYMBOLE = "PSP5.PA"
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
      "Accept": "*/*", "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8"}


def lire(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as r:
        return r.read().decode("utf-8", "replace")


def yahoo():
    for hote in ("query1", "query2"):
        try:
            d = json.loads(lire(f"https://{hote}.finance.yahoo.com/v8/finance/chart/{SYMBOLE}?range=5d&interval=1d"))
            meta = d["chart"]["result"][0]["meta"]
            prix = float(meta["regularMarketPrice"])
            quand = datetime.fromtimestamp(meta.get("regularMarketTime") or 0, timezone.utc)
            return prix, quand, "Yahoo Finance"
        except Exception as e:  # on essaie la source suivante
            print(f"Yahoo {hote} : {e}", file=sys.stderr)
    return None


def euronext():
    try:
        html = lire(f"https://live.euronext.com/fr/ajax/getDetailedQuote/{ISIN}-XPAR")
        m = re.search(r'id="header-instrument-price"[^>]*>\s*([\d\s.,]+)<', html)
        if not m:
            return None
        prix = float(m.group(1).replace(" ", "").replace(" ", "").replace(",", "."))
        return prix, datetime.now(timezone.utc), "Euronext"
    except Exception as e:
        print(f"Euronext : {e}", file=sys.stderr)
        return None


def nombre(t):
    return float(t.replace("\u202f", "").replace("\xa0", "").replace(" ", "").replace(",", "."))


def justetf():
    try:
        d = json.loads(lire(f"https://www.justetf.com/api/etfs/{ISIN}/quote?locale=fr&currency=EUR&isin={ISIN}"))
        prix = float(d["latestQuote"]["raw"])
        quand = d.get("latestQuoteDate")
        quand = datetime.fromisoformat(quand).replace(tzinfo=timezone.utc) if quand else datetime.now(timezone.utc)
        return prix, quand, "justETF"
    except Exception as e:
        print(f"justETF : {e}", file=sys.stderr)
        return None


def boursorama():
    try:
        html = lire("https://www.boursorama.com/bourse/trackers/cours/1rTPSP5/")
        m = re.search(r'c-instrument--last"[^>]*>\s*([\d\s.,\u202f\xa0]+)<', html)
        if not m:
            print("Boursorama : prix introuvable", file=sys.stderr)
            return None
        return nombre(m.group(1)), datetime.now(timezone.utc), "Boursorama"
    except Exception as e:
        print(f"Boursorama : {e}", file=sys.stderr)
        return None


# Sources intrajournalières d'abord ; justETF (cours de la veille) en secours.
resultat = None
for source in (boursorama, euronext, yahoo, justetf):
    r = source()
    print(f"{source.__name__} : {r}", file=sys.stderr)
    if r and 5 < r[0] < 1000 and not resultat:
        resultat = r
if not resultat:
    sys.exit("Aucune source n'a répondu")
prix, quand, source = resultat
# Garde-fou : un prix aberrant ne doit jamais arriver dans l'appli.
if not (5 < prix < 1000):
    sys.exit(f"Prix aberrant : {prix}")
donnees = {ISIN: {"nom": "Amundi PEA S&P 500 UCITS ETF Acc", "symbole": "PSP5", "prix": round(prix, 4),
                  "devise": "EUR", "date": quand.isoformat(timespec="seconds"), "source": source},
           "maj": datetime.now(timezone.utc).isoformat(timespec="seconds")}
with open(sys.argv[1] if len(sys.argv) > 1 else "cours.json", "w") as f:
    json.dump(donnees, f, ensure_ascii=False, indent=1)
print(json.dumps(donnees, ensure_ascii=False))
