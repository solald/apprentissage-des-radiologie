"""Prépare le fichier de questions personnelles à importer dans le site (Réglages › Mon compte).
   python3 outils/bascule.py banque-complete.json sortie.json [reponses.jsonl faits.json]
Contient ce que maj-banque.py écarte. Entrée et sortie restent hors de ce dépôt, qui est public."""
import datetime, json, pathlib, sys

RACINE = pathlib.Path(__file__).resolve().parent.parent
source, sortie = (pathlib.Path(a).resolve() for a in sys.argv[1:3])
assert RACINE not in source.parents and RACINE not in sortie.parents, "Ces fichiers sont privés : les sortir du dépôt public."
publique = {(q["m"], q["id"]) for q in json.loads((RACINE / "banque.json").read_text("utf-8"))}
complete = json.loads(source.read_text("utf-8"))
prive = [q for q in complete if q["t"] == "Livre" or "RI vasculaire" in q["m"]]
reste = [q for q in complete if (q["m"], q["id"]) not in publique and q not in prive]
assert all(q["t"] in ("Appro", "RI") for q in reste), "rubrique inconnue : décider si elle est publique ou privée"
if reste:
    print(len(reste), "questions publiques pas encore publiées sur le site")
x = {"v": 1, "type": "prive", "noms": {"RI vasculaire": "Cours avancés", "Livre RI": "Guide RI"}, "banque": prive}


def base36(n):
    s = ""
    while n:
        n, r = divmod(n, 36)
        s = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + s
    return s


if len(sys.argv) > 3:
    r, d = {}, {}
    for l in pathlib.Path(sys.argv[3]).read_text("utf-8").splitlines():
        if not l.startswith("{"):
            continue
        o = json.loads(l)["data"]
        # instant du serveur : l'heure notée par la page est tantôt locale, tantôt universelle
        t = datetime.datetime.strptime(json.loads(l)["updatedAt"][:19] + "+0000", "%Y-%m-%dT%H:%M:%S%z")
        ms = int(t.timestamp() * 1000)
        while (k := f'{o["m"]}|{o["id"]}|{base36(ms)}') in r:
            ms += 1
        r[k] = "".join(o["faux"])
    for f in json.loads(pathlib.Path(sys.argv[4]).read_text("utf-8")):
        d["faits/" + f["id"]] = {"v": f["data"], "t": int(datetime.datetime.strptime(f["data"]["date"], "%Y-%m-%d").timestamp() * 1000)}
    x["progression"] = {"v": 1, "g": [], "r": r, "d": d}
    print(len(r), "réponses,", len(d), "cours faits")
assert len(json.dumps(x, ensure_ascii=False).encode()) < 5_000_000, "Drive refuse plus de 5 Mo en un envoi"
sortie.write_text(json.dumps(x, ensure_ascii=False, separators=(",", ":")), "utf-8")
sortie.chmod(0o600)
print(len(prive), "questions personnelles,", sortie.stat().st_size // 1000, "ko")
