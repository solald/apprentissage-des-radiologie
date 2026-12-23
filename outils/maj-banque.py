"""Tire banque.json (publique) de la banque complète.
   python3 outils/maj-banque.py /chemin/vers/banque-complete.json
La banque complète ne doit jamais être copiée dans ce dépôt : tout ce qui s'y trouve est public."""
import json, pathlib, sys

RACINE = pathlib.Path(__file__).resolve().parent.parent
source = pathlib.Path(sys.argv[1]).resolve()
assert RACINE not in source.parents, "La banque complète est dans le dépôt public : la déplacer d'abord."

cle = lambda q: (q["m"], q["id"])
# liste blanche : une rubrique nouvelle n'est jamais publiée sans décision
pub = [q for q in json.loads(source.read_text("utf-8")) if q["t"] in ("Appro", "RI") and "RI vasculaire" not in q["m"]]

assert pub and len({cle(q) for q in pub}) == len(pub), "identifiants en double"
for q in pub:
    assert len(q["p"]) == len(q["v"]) == len(q["k"]) == 5 and all(type(v) is bool for v in q["v"]), cle(q)
    inconnus = set(q) - set("t m c id q p v k n r a e".split())
    assert not inconnus, f"{cle(q)} : champ inconnu {inconnus}"
texte = json.dumps(pub, ensure_ascii=False, separators=(",", ":"))
for mot in ("http://", "https://", "file:", "Livre RI", "ClinicalKey"):
    assert mot not in texte, f"« {mot} » trouvé dans la banque publique"

dest = RACINE / "banque.json"
A, N = {cle(q): q for q in json.loads(dest.read_text("utf-8"))}, {cle(q): q for q in pub}
print(f"{len(N)} questions, dont {sum(bool(q.get('a')) for q in pub)} en réserve")
print(f"ajoutées {len(N.keys() - A.keys())}, retirées {len(A.keys() - N.keys())}, modifiées {sum(A[k] != N[k] for k in A.keys() & N.keys())}")
dest.write_text(texte, "utf-8")
