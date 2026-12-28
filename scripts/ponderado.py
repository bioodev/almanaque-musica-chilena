#!/usr/bin/env python3
"""Ranking ponderado (Borda normalizado) por obra y por artista.

Regla:
- Cada lista aporta como máximo 1 punto por obra (o artista).
- Si la lista rankea: puntos = (N - pos + 1) / N  (N = total_lista si la fuente lo declara —listas capturadas parcialmente—; si no, la mayor posición registrada en esa lista).
- Si la lista no rankea (mención suelta): 0.5 (trato de empate en el medio).
- `puntos` = suma sobre listas; `puntos_2026` = solo listas publicadas en 2026.
- Para artistas: por lista se toma el máximo de sus obras (no se duplica si aparece varias veces).

Salida: data/ponderado.json
"""
import json, pathlib, collections, unicodedata, re

BASE = pathlib.Path(__file__).resolve().parent.parent
TITLE_ALIAS = {
    "lucy miro el mundo y noto que esta girando": "lucy miro al mundo y noto que esta girando",
    "sociedad socorro mutuo": "sociedad de socorro mutuo",
    "roy h gloover": "roy h glover",
    "circulo de fuego": "circulos de fuego",
    "anticuecas subterraneas": "anticuecas subterraneas reconstruidas",
    "mujer fatal vol 2": "femme fatale vol 2",
    "echaremos el cielo abajo a patas": "echaremos el cielo abajo a patadas",
    "anticuecas": "anticuecas subterraneas reconstruidas",
}


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def main():
    rec = json.loads((BASE / "data" / "recomendaciones.json").read_text())
    # posición máxima por fuente
    nmax = {}
    src = json.loads((BASE / "data" / "sources.json").read_text())
    for sc, v in src.items():
        if v.get("total_lista"):
            nmax[sc] = int(v["total_lista"])
    for m in rec:
        if m.get("posicion") is not None:
            nmax[m["shortcode"]] = max(nmax.get(m["shortcode"], 0), int(m["posicion"]))

    def es2026(m):
        # listas publicadas en 2026, pero los discos históricos no entran al ranking 2026
        return m.get("anio_lista") == "2026" and (m.get("anio") is None or m["anio"] >= 2025)

    def pts(m):
        p = m.get("posicion")
        if p is None:
            return 0.5
        n = nmax.get(m["shortcode"]) or 1
        return (n - int(p) + 1) / n

    obras = collections.defaultdict(lambda: {"puntos": 0.0, "p2026": 0.0, "listas": set(), "pos": []})
    arts = collections.defaultdict(lambda: {"puntos": 0.0, "p2026": 0.0, "listas": set()})
    art_list_src = collections.defaultdict(dict)  # artista -> {shortcode: max pts}

    for m in rec:
        if m.get("obra"):
            key = f"{m['artista_id']} :: {TITLE_ALIAS.get(norm(m['obra']), norm(m['obra']))}"
            w = obras[key]
            w["artista"] = m["artista_canon"]
            w["obra"] = m["obra"]
            w["puntos"] += pts(m)
            w["listas"].add(m["autor"])
            if es2026(m):
                w["p2026"] += pts(m)
            if m.get("posicion") is not None:
                w["pos"].append(int(m["posicion"]))
            a = arts[m["artista_id"]]
            a["artista"] = m["artista_canon"]
            a["listas"].add(m["autor"])
            if es2026(m):
                pass
            d = art_list_src[m["artista_id"]]
            # clave única por fuente (si hay varias obras, tomar la mejor)
            k2 = (m["autor"], m["shortcode"])
            d[k2] = max(d.get(k2, 0.0), pts(m))

    for aid, d in art_list_src.items():
        arts[aid]["puntos"] = sum(d.values())
        # p2026: recalcular solo fuentes 2026
        src2026 = {m["shortcode"] for m in rec if es2026(m)}
        arts[aid]["p2026"] = sum(v for (_, sc), v in d.items() if sc in src2026)

    o = [{"clave": k, "artista": v["artista"], "obra": v["obra"], "puntos": round(v["puntos"], 2),
          "p2026": round(v["p2026"], 2), "listas": len(v["listas"]), "posiciones": sorted(v["pos"])}
         for k, v in obras.items()]
    o.sort(key=lambda x: (-x["p2026"], -x["puntos"], x["artista"].lower()))
    a = [{"artista_id": k, "artista": v["artista"], "puntos": round(v["puntos"], 2),
          "p2026": round(v["p2026"], 2), "listas": len(v["listas"])}
         for k, v in arts.items()]
    a.sort(key=lambda x: (-x["p2026"], -x["puntos"], x["artista"].lower()))

    out = {
        "regla": "Borda normalizado: puntos = (N - pos + 1)/N por lista rankeada; 0.5 si la lista no rankea; máximo 1 por lista.",
        "obras": o, "artistas": a,
    }
    (BASE / "data" / "ponderado.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print("obras", len(o), "artistas", len(a))
    print("\nTOP 20 PONDERADO OBRAS (2026):")
    for x in o[:20]:
        print(f'{x["p2026"]:5.2f} | {x["puntos"]:5.2f} | {x["listas"]} | {x["artista"]} — {x["obra"]}')
    print("\nTOP 15 PONDERADO ARTISTAS (2026):")
    for x in a[:15]:
        print(f'{x["p2026"]:5.2f} | {x["puntos"]:5.2f} | {x["listas"]} | {x["artista"]}')


if __name__ == "__main__":
    main()
